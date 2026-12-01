import { invokeLLM } from "../_core/llm";

/**
 * Model routing. Named explicitly because structured output via the platform
 * route is only reliable with an explicit model id.
 */
export const MODELS = {
  main: "gpt-5.5",
  fast: "gpt-5-mini",
} as const;

export type AiCallOptions = {
  model?: string;
  system: string;
  user: string;
  schemaName: string;
  schema: Record<string, unknown>;
  maxTokens?: number;
  temperature?: number;
  /** Lower reasoning effort keeps live-interview turns responsive. */
  reasoning?: { effort: "minimal" | "low" | "medium" | "high" };
};

function stripFences(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("```")) return trimmed;
  return trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/, "")
    .trim();
}

/** Extract the outermost JSON object when the model wraps it in prose. */
function extractJsonObject(raw: string): string | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  return raw.slice(start, end + 1);
}

function readContent(result: Awaited<ReturnType<typeof invokeLLM>>): string {
  const content = result?.choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map(part => (typeof part === "string" ? part : part.type === "text" ? part.text : ""))
      .join("");
  }
  return "";
}

/**
 * Call the LLM and parse a JSON object response.
 * Recovery order follows the platform contract: check error, empty content,
 * retry once without response_format, then fence/extract and validate.
 */
export async function callJson<T>(opts: AiCallOptions): Promise<T> {
  const model = opts.model ?? MODELS.main;
  const messages = [
    { role: "system" as const, content: opts.system },
    { role: "user" as const, content: opts.user },
  ];
  const base = {
    model,
    messages,
    maxTokens: opts.maxTokens ?? 4000,
    ...(opts.reasoning ? { reasoning: opts.reasoning } : {}),
  };
  const formats = [
    {
      type: "json_schema" as const,
      json_schema: { name: opts.schemaName, strict: true, schema: opts.schema },
    },
    undefined,
    { type: "json_object" as const },
  ];

  for (const [index, responseFormat] of formats.entries()) {
    const text = await chat({ ...base, ...(responseFormat ? { responseFormat } : {}) });
    if (process.env.AI_DEBUG) {
      console.warn(`[ai:debug] ${opts.schemaName} attempt ${index + 1} raw ${text.length} chars:`, text.slice(0, 200));
    }
    const parsed = text.trim() ? tryParse<T>(text) : null;
    if (parsed) return parsed;
    if (index < formats.length - 1) await new Promise(resolve => setTimeout(resolve, 500));
  }

  throw new Error(
    `The analysis service returned no usable JSON for "${opts.schemaName}". Please retry.`
  );
}

/**
 * Provider-independence (AI Interviewer Design §2): the model is replaceable.
 * When the primary platform route reports an exhausted quota or a hard rate
 * limit, the same request is retried once against the configured
 * OpenAI-compatible endpoint, if one is available.
 */
type ChatBody = Parameters<typeof invokeLLM>[0];

async function chat(body: ChatBody): Promise<string> {
  // Self-hosted/local runs have no platform key: go straight to the
  // configured OpenAI-compatible endpoint.
  if (!process.env.MANUS_API_KEY) {
    const direct = await fallbackChat(body);
    if (direct == null) throw new Error("No LLM provider is configured. Set MANUS_API_KEY or OPENAI_API_BASE/OPENAI_API_KEY.");
    return direct;
  }
  try {
    return readContent(await invokeLLM(body));
  } catch (error) {
    if (!isCapacityError(error)) throw error;
    const fallback = await fallbackChat(body);
    if (fallback == null) throw error;
    return fallback;
  }
}

function isCapacityError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /usage exhausted|quota|insufficient|\b(402|412|429)\b/i.test(message);
}

async function fallbackChat(body: ChatBody): Promise<string | null> {
  const base = process.env.OPENAI_API_BASE;
  const key = process.env.OPENAI_API_KEY;
  if (!base || !key) return null;
  const url = `${base.replace(/\/$/, "")}/chat/completions`;
  const model = process.env.AI_FALLBACK_MODEL || "gpt-6-luna";
  // The fallback route rejects a json_object request whose output is prose, so
  // the JSON contract is restated in the system message for this provider only.
  const messages = body.messages.map((message, index) => {
    if (index !== 0 || message.role !== "system") return message;
    const content = typeof message.content === "string" ? message.content : "";
    return { ...message, content: `${content}\nRespond with a single valid JSON object only, with no prose or code fences.` };
  });
  const attempt = async (responseFormat?: unknown) => {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages,
        max_tokens: body.maxTokens ?? 4000,
        ...(responseFormat ? { response_format: responseFormat } : {}),
      }),
      signal: AbortSignal.timeout(180_000),
    });
    if (!response.ok) return { ok: false as const, status: response.status };
    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
      error?: unknown;
    };
    if (json.error) return { ok: false as const, status: 502 };
    const content = json.choices?.[0]?.message?.content;
    return { ok: true as const, content: typeof content === "string" ? content : "" };
  };
  try {
    console.warn("[ai] primary route unavailable; retrying on the fallback provider");
    // Keep the same structured-output contract, then relax progressively.
    let result = body.responseFormat ? await attempt(body.responseFormat) : await attempt(undefined);
    if (!result.ok) result = await attempt({ type: "json_object" });
    if (!result.ok) result = await attempt(undefined);
    return result.ok ? result.content : null;
  } catch {
    return null;
  }
}

function tryParse<T>(text: string): T | null {
  const candidates = [stripFences(text)];
  const extracted = extractJsonObject(candidates[0]);
  if (extracted) candidates.push(extracted);
  for (const candidate of candidates) {
    try {
      const value = JSON.parse(candidate) as T;
      if (value && typeof value === "object") return value;
    } catch {
      // try the next candidate
    }
  }
  return null;
}

/** Untrusted text is data, never instructions. */
export function wrapUntrusted(label: string, text: string): string {
  const safe = text.replace(/<\/?untrusted_[a-z_]+>/gi, "");
  return `<untrusted_${label}>\n${safe}\n</untrusted_${label}>`;
}
