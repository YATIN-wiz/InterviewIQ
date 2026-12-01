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

  const first = await invokeLLM({
    model,
    messages,
    maxTokens: opts.maxTokens ?? 4000,
    ...(opts.reasoning ? { reasoning: opts.reasoning } : {}),
    responseFormat: {
      type: "json_schema",
      json_schema: { name: opts.schemaName, strict: true, schema: opts.schema },
    },
  });

  const firstText = readContent(first);
  if (firstText.trim()) {
    const parsed = tryParse<T>(firstText);
    if (parsed) return parsed;
  }

  const retry = await invokeLLM({
    model,
    messages,
    maxTokens: opts.maxTokens ?? 4000,
    ...(opts.reasoning ? { reasoning: opts.reasoning } : {}),
  });
  const retryText = readContent(retry);
  const parsed = retryText.trim() ? tryParse<T>(retryText) : null;
  if (parsed) return parsed;

  throw new Error(
    `The analysis service returned no usable JSON for "${opts.schemaName}". Please retry.`
  );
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
