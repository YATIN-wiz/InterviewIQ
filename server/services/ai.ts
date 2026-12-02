import { ENV } from "../_core/env";
import { invokeLLM } from "../_core/llm";

/**
 * Model routing. Named explicitly because structured output is most reliable
 * with an explicit model id.
 */
export const MODELS = {
  get main() {
    return ENV.geminiModel;
  },
  get fast() {
    return ENV.geminiFastModel;
  },
};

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
    ...(typeof opts.temperature === "number" ? { temperature: opts.temperature } : {}),
    ...(opts.reasoning ? { reasoning: opts.reasoning } : {}),
  };
  const formats = [
    {
      type: "json_schema" as const,
      json_schema: { name: opts.schemaName, strict: true, schema: opts.schema },
    },
    { type: "json_object" as const },
    undefined,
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
 * Uses the Google Gemini API directly when MANUS_API_KEY is unset, and also
 * serves as the fallback when the primary platform route hits quota/rate limits.
 */
type ChatBody = Parameters<typeof invokeLLM>[0] & { temperature?: number };

async function chat(body: ChatBody): Promise<string> {
  // Self-hosted/local runs have no platform key: go straight to Gemini API.
  if (!ENV.forgeApiKey) {
    const direct = await geminiChat(body);
    if (direct == null) {
      throw new Error("No LLM provider is configured. Set GEMINI_API_KEY (or MANUS_API_KEY).");
    }
    return direct;
  }
  try {
    return readContent(await invokeLLM(body));
  } catch (error) {
    if (!isCapacityError(error)) throw error;
    const fallback = await geminiChat(body);
    if (fallback == null) throw error;
    return fallback;
  }
}

function isCapacityError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /usage exhausted|quota|insufficient|\b(402|412|429)\b/i.test(message);
}

type ThinkingEffort = "minimal" | "low" | "medium" | "high";

function buildThinkingConfig(model: string, reasoning?: Record<string, unknown>) {
  const effort = reasoning?.effort as ThinkingEffort | undefined;
  if (!effort) return undefined;
  if (/^gemini-2\./i.test(model)) {
    const budgets: Record<ThinkingEffort, number> = {
      minimal: 0,
      low: 1024,
      medium: 4096,
      high: 8192,
    };
    return { thinkingBudget: budgets[effort] };
  }
  return { thinkingLevel: effort };
}

function extractMessageText(content: ChatBody["messages"][number]["content"]): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map(part => (typeof part === "string" ? part : part.type === "text" ? part.text : ""))
      .filter(Boolean)
      .join("\n");
  }
  return content.type === "text" ? content.text : "";
}

function formatGeminiError(status: number, rawDetail: string): string {
  let detail = rawDetail.trim();
  if (detail.startsWith("{")) {
    try {
      const parsed = JSON.parse(detail) as { error?: { message?: string; status?: string } };
      if (parsed.error?.message) {
        detail = parsed.error.status ? `${parsed.error.status}: ${parsed.error.message}` : parsed.error.message;
      }
    } catch {
      // keep raw detail
    }
  }
  return `Gemini API request failed (${status})${detail ? `: ${detail.slice(0, 300)}` : ""}`;
}

const MODEL_COOLDOWN_MS = 60_000;
const degradedModels = new Map<string, number>();

export function clearGeminiCooldowns() {
  degradedModels.clear();
}

function isModelOnCooldown(model: string): boolean {
  const until = degradedModels.get(model);
  if (!until) return false;
  if (Date.now() > until) {
    degradedModels.delete(model);
    return false;
  }
  return true;
}

async function geminiChat(body: ChatBody): Promise<string | null> {
  const key = ENV.geminiApiKey;
  if (!key) return null;

  const base = ENV.geminiApiBase.replace(/\/+$/, "");
  const primaryModel = body.model || ENV.geminiModel;
  const allCandidates = Array.from(
    new Set(
      [
        primaryModel,
        ENV.geminiFastModel,
        "gemini-3.5-flash-lite",
        "gemini-2.5-flash",
        "gemini-2.5-flash-lite",
      ].filter(Boolean)
    )
  );
  const activeCandidates = allCandidates.filter(m => !isModelOnCooldown(m));
  const candidateModels = activeCandidates.length > 0 ? activeCandidates : allCandidates;

  const systemParts = body.messages
    .filter(m => m.role === "system")
    .map(m => extractMessageText(m.content))
    .filter(Boolean);
  if (body.responseFormat?.type !== "json_schema") {
    systemParts.push("Respond with a single valid JSON object only, with no prose or code fences.");
  }

  const contents = body.messages
    .filter(m => m.role !== "system")
    .map(m => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: extractMessageText(m.content) }],
    }));

  const runRequest = async (model: string, includeThinking: boolean): Promise<Response> => {
    const url = `${base}/models/${encodeURIComponent(model)}:generateContent`;
    const generationConfig: Record<string, unknown> = {
      maxOutputTokens: body.maxTokens ?? 4000,
    };
    if (typeof body.temperature === "number") {
      generationConfig.temperature = body.temperature;
    }
    if (body.responseFormat?.type === "json_schema") {
      generationConfig.responseMimeType = "application/json";
      generationConfig.responseJsonSchema = body.responseFormat.json_schema.schema;
    } else if (body.responseFormat?.type === "json_object") {
      generationConfig.responseMimeType = "application/json";
    }
    if (includeThinking) {
      const thinkingConfig = buildThinkingConfig(model, body.reasoning);
      if (thinkingConfig) generationConfig.thinkingConfig = thinkingConfig;
    }

    const payload: Record<string, unknown> = {
      contents,
      generationConfig,
    };
    if (systemParts.length > 0) {
      payload.systemInstruction = {
        parts: [{ text: systemParts.join("\n") }],
      };
    }

    return fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": key,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(180_000),
    });
  };

  let lastResponse: Response | null = null;
  let lastErrorText = "";

  for (let mIdx = 0; mIdx < candidateModels.length; mIdx++) {
    const model = candidateModels[mIdx];
    const hasNextModel = mIdx < candidateModels.length - 1;
    let includeThinking = Boolean(body.reasoning);

    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await runRequest(model, includeThinking);
      if (response.ok) {
        lastResponse = response;
        break;
      }

      if (response.status === 400 && includeThinking) {
        // Some custom or older Gemini models reject thinkingConfig; retry without it.
        await response.body?.cancel().catch(() => undefined);
        includeThinking = false;
        continue;
      }

      const retryable = response.status === 429 || response.status >= 500 || response.status === 404;
      if (retryable) {
        if (attempt === 0 && response.status !== 404) {
          await response.body?.cancel().catch(() => undefined);
          await new Promise(resolve => setTimeout(resolve, 700));
          continue;
        }
        if (hasNextModel) {
          await response.body?.cancel().catch(() => undefined);
          degradedModels.set(model, Date.now() + MODEL_COOLDOWN_MS);
          console.warn(`[ai] Gemini model "${model}" returned ${response.status}; failing over to "${candidateModels[mIdx + 1]}"`);
          lastResponse = response;
          break;
        }
      }

      lastErrorText = await response.text().catch(() => "");
      lastResponse = response;
      break;
    }

    if (lastResponse?.ok) break;
    // Non-retryable error (e.g. 401/403, or 400 after thinking fallback): stop trying more models.
    if (
      lastResponse &&
      lastResponse.status !== 429 &&
      lastResponse.status < 500 &&
      lastResponse.status !== 404
    ) {
      break;
    }
  }

  if (!lastResponse) return null;

  if (!lastResponse.ok) {
    const detail = lastErrorText || (await lastResponse.text().catch(() => ""));
    if (lastResponse.status === 400 && body.responseFormat?.type === "json_schema") {
      console.warn(`[ai] Gemini rejected json_schema (${detail.slice(0, 200)}); falling back to relaxed format`);
      return "";
    }
    throw new Error(formatGeminiError(lastResponse.status, detail));
  }

  const json = (await lastResponse.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    }>;
    error?: { code?: number; message?: string };
  };
  if (json.error) {
    throw new Error(`Gemini API error: ${json.error.message || "Unknown error"}`);
  }

  const parts = json.candidates?.[0]?.content?.parts ?? [];
  return parts
    .filter(part => !part.thought && typeof part.text === "string")
    .map(part => part.text)
    .join("");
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
