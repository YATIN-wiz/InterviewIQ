import { ENV } from "../_core/env";

export type TranscriptionResult = {
  text: string;
  confidence: number | null;
  language: string | null;
  duration: number | null;
  sttModel: string;
};

const MAX_BYTES = 16 * 1024 * 1024;

function extensionFor(mimeType: string): string {
  const map: Record<string, string> = {
    "audio/webm": "webm",
    "audio/ogg": "ogg",
    "audio/mp4": "m4a",
    "audio/mpeg": "mp3",
    "audio/mp3": "mp3",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
  };
  return map[mimeType.split(";")[0]] ?? "webm";
}

/**
 * Transcribe a recorded answer with the platform speech service when
 * configured, or directly via the Gemini API. The key stays on the server.
 */
export async function transcribeAnswer(
  buffer: Buffer,
  mimeType: string,
  prompt?: string
): Promise<TranscriptionResult> {
  if (buffer.length === 0) throw new Error("The recording was empty.");
  if (buffer.length > MAX_BYTES) {
    throw new Error("That recording is too long. Keep answers under about 4 minutes.");
  }

  const type = mimeType.split(";")[0] || "audio/webm";
  const instruction =
    prompt?.slice(0, 600) ||
    "Transcribe the candidate's spoken interview answer in English. Keep technical terms, product names and acronyms accurate.";

  if (ENV.forgeApiUrl && ENV.forgeApiKey) {
    return transcribeWithForge(buffer, type, instruction);
  }
  if (ENV.geminiApiKey) {
    return transcribeWithGemini(buffer, type, instruction);
  }
  throw new Error("Speech transcription is not configured for this project. Set GEMINI_API_KEY.");
}

async function transcribeWithForge(
  buffer: Buffer,
  type: string,
  instruction: string
): Promise<TranscriptionResult> {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(buffer)], { type }), `answer.${extensionFor(type)}`);
  form.append("model", "whisper-1");
  form.append("response_format", "verbose_json");
  form.append("prompt", instruction);

  const base = ENV.forgeApiUrl.endsWith("/") ? ENV.forgeApiUrl : `${ENV.forgeApiUrl}/`;
  const url = new URL("v1/audio/transcriptions", base).toString();
  const response = await fetch(url, {
    method: "POST",
    headers: { authorization: `Bearer ${ENV.forgeApiKey}`, "Accept-Encoding": "identity" },
    body: form,
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Transcription failed (${response.status}). ${detail.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    text?: string;
    language?: string;
    duration?: number;
    segments?: Array<{ avg_logprob?: number; no_speech_prob?: number }>;
  };

  const text = (data.text ?? "").trim();
  if (!text) throw new Error("No speech was detected in that recording. Try again or type your answer.");

  const segments = data.segments ?? [];
  const logprobs = segments
    .map(s => s.avg_logprob)
    .filter((v): v is number => typeof v === "number");
  // Map whisper's average log-probability into a rough 0-1 confidence signal.
  const confidence = logprobs.length
    ? Math.max(0, Math.min(1, Number((Math.exp(logprobs.reduce((a, b) => a + b, 0) / logprobs.length)).toFixed(3))))
    : null;

  return {
    text,
    confidence,
    language: data.language ?? null,
    duration: data.duration ?? null,
    sttModel: "whisper-1",
  };
}

async function transcribeWithGemini(
  buffer: Buffer,
  type: string,
  instruction: string
): Promise<TranscriptionResult> {
  const base = ENV.geminiApiBase.replace(/\/+$/, "");
  const primaryModel = process.env.GEMINI_STT_MODEL || ENV.geminiFastModel;
  const candidateModels = Array.from(
    new Set([primaryModel, "gemini-3.5-flash-lite", "gemini-2.5-flash", "gemini-2.5-flash-lite"].filter(Boolean))
  );

  const payload = JSON.stringify({
    systemInstruction: {
      parts: [
        {
          text: `${instruction} Return only valid JSON with keys "text" (verbatim transcript, or empty string if silent) and "language" (ISO code or null). Do not summarize, paraphrase, or answer the interview question.`,
        },
      ],
    },
    contents: [
      {
        role: "user",
        parts: [
          { text: "Transcribe this audio recording verbatim." },
          { inlineData: { mimeType: type, data: buffer.toString("base64") } },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: "application/json",
      responseJsonSchema: {
        type: "object",
        properties: {
          text: { type: "string" },
          language: { type: ["string", "null"] },
        },
        required: ["text", "language"],
        additionalProperties: false,
      },
    },
  });

  let usedModel = primaryModel;
  let response: Response | null = null;

  for (let i = 0; i < candidateModels.length; i++) {
    const model = candidateModels[i];
    usedModel = model;
    const url = `${base}/models/${encodeURIComponent(model)}:generateContent`;
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": ENV.geminiApiKey,
      },
      body: payload,
      signal: AbortSignal.timeout(120_000),
    });
    if (response.ok) break;
    const retryable = response.status === 429 || response.status >= 500 || response.status === 404;
    if (!retryable || i === candidateModels.length - 1) break;
    await response.body?.cancel().catch(() => undefined);
    await new Promise(resolve => setTimeout(resolve, 600));
  }

  if (!response || !response.ok) {
    const detail = response ? await response.text().catch(() => "") : "";
    throw new Error(`Gemini transcription failed (${response?.status ?? 500}). ${detail.slice(0, 200)}`);
  }

  const json = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
  };
  const raw = (json.candidates?.[0]?.content?.parts ?? [])
    .filter(p => !p.thought && typeof p.text === "string")
    .map(p => p.text)
    .join("")
    .trim();

  let parsed: { text?: string; language?: string | null } = {};
  try {
    parsed = JSON.parse(raw) as { text?: string; language?: string | null };
  } catch {
    parsed = { text: raw, language: null };
  }

  const text = (parsed.text ?? "").trim();
  if (!text) throw new Error("No speech was detected in that recording. Try again or type your answer.");

  return {
    text,
    confidence: null,
    language: parsed.language ?? null,
    duration: null,
    sttModel: usedModel,
  };
}
