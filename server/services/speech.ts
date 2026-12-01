import { ENV } from "../_core/env";

export type TranscriptionResult = {
  text: string;
  confidence: number | null;
  language: string | null;
  duration: number | null;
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
 * Transcribe a recorded answer with the platform speech service (whisper-1,
 * which reports segment confidence). The key stays on the server.
 */
export async function transcribeAnswer(
  buffer: Buffer,
  mimeType: string,
  prompt?: string
): Promise<TranscriptionResult> {
  if (!ENV.forgeApiUrl || !ENV.forgeApiKey) {
    throw new Error("Speech transcription is not configured for this project.");
  }
  if (buffer.length === 0) throw new Error("The recording was empty.");
  if (buffer.length > MAX_BYTES) {
    throw new Error("That recording is too long. Keep answers under about 4 minutes.");
  }

  const form = new FormData();
  const type = mimeType.split(";")[0] || "audio/webm";
  form.append("file", new Blob([new Uint8Array(buffer)], { type }), `answer.${extensionFor(type)}`);
  form.append("model", "whisper-1");
  form.append("response_format", "verbose_json");
  form.append(
    "prompt",
    prompt?.slice(0, 600) ||
      "Transcribe the candidate's spoken interview answer in English. Keep technical terms, product names and acronyms accurate."
  );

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
  };
}
