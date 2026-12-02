import { afterEach, describe, expect, it, vi } from "vitest";
import { callJson, clearGeminiCooldowns, MODELS } from "./services/ai";
import { transcribeAnswer } from "./services/speech";

afterEach(() => {
  clearGeminiCooldowns();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Gemini API integration", () => {
  it("throws a clear error when neither GEMINI_API_KEY nor MANUS_API_KEY is configured", async () => {
    vi.stubEnv("MANUS_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "");
    const request = vi.fn();
    vi.stubGlobal("fetch", request);

    await expect(
      callJson({
        system: "Return JSON",
        user: "Hello",
        schemaName: "test_schema",
        schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] },
      })
    ).rejects.toThrow("GEMINI_API_KEY");
    expect(request).not.toHaveBeenCalled();
  });

  it("calls Gemini generateContent with responseJsonSchema, thinkingLevel, and ignores thought parts", async () => {
    vi.stubEnv("MANUS_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    vi.stubEnv("GEMINI_API_BASE", "https://generativelanguage.googleapis.com/v1beta");
    vi.stubEnv("GEMINI_MODEL", "gemini-4-hydrogen");

    const request = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  { text: "internal reasoning should be ignored", thought: true },
                  { text: JSON.stringify({ score: 5, label: "strong" }) },
                ],
              },
            },
          ],
        })
      )
    );
    vi.stubGlobal("fetch", request);

    const schema = {
      type: "object",
      properties: { score: { type: "integer" }, label: { type: "string" } },
      required: ["score", "label"],
      additionalProperties: false,
    };

    const result = await callJson<{ score: number; label: string }>({
      model: MODELS.main,
      system: "Evaluate candidate",
      user: "Answer text",
      schemaName: "eval_test",
      schema,
      maxTokens: 1200,
      reasoning: { effort: "low" },
    });

    expect(result).toEqual({ score: 5, label: "strong" });
    expect(request).toHaveBeenCalledTimes(1);

    const [url, init] = request.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("test-gemini-key");

    const body = JSON.parse(String(init.body));
    expect(body.systemInstruction).toEqual({ parts: [{ text: "Evaluate candidate" }] });
    expect(body.contents).toEqual([{ role: "user", parts: [{ text: "Answer text" }] }]);
    expect(body.generationConfig).toMatchObject({
      maxOutputTokens: 1200,
      responseMimeType: "application/json",
      responseJsonSchema: schema,
      thinkingConfig: { thinkingLevel: "low" },
    });
  });

  it("retries without thinkingConfig and falls back to relaxed JSON format on 400", async () => {
    vi.stubEnv("MANUS_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");

    const request = vi
      .fn()
      // 1st attempt: 400 with thinkingConfig
      .mockResolvedValueOnce(new Response("thinking unsupported", { status: 400 }))
      // 2nd attempt (inline retry without thinkingConfig): 400 with responseJsonSchema
      .mockResolvedValueOnce(new Response("schema unsupported", { status: 400 }))
      // 3rd attempt (callJson json_object format): succeeds
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify({ ok: true }) }] } }],
          })
        )
      );
    vi.stubGlobal("fetch", request);

    const result = await callJson<{ ok: boolean }>({
      model: "gemini-2.5-flash",
      system: "Return JSON",
      user: "Ping",
      schemaName: "ping_schema",
      schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] },
      reasoning: { effort: "low" },
    });

    expect(result).toEqual({ ok: true });
    expect(request).toHaveBeenCalledTimes(3);

    const firstBody = JSON.parse(String((request.mock.calls[0][1] as RequestInit).body));
    expect(firstBody.generationConfig.thinkingConfig).toEqual({ thinkingBudget: 1024 });

    const thirdBody = JSON.parse(String((request.mock.calls[2][1] as RequestInit).body));
    expect(thirdBody.generationConfig.responseMimeType).toBe("application/json");
    expect(thirdBody.generationConfig.responseJsonSchema).toBeUndefined();
  });

  it("falls back to Gemini API when MANUS_API_KEY hits a 429 capacity error", async () => {
    vi.stubEnv("MANUS_API_URL", "https://api.example");
    vi.stubEnv("MANUS_API_KEY", "manus-key");
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    vi.stubEnv("GEMINI_FAST_MODEL", "gemini-3.5-flash-lite");

    const request = vi
      .fn()
      // invokeLLM retries 429 up to RETRY_MAX_RETRIES (4) => 5 calls, all 429
      .mockResolvedValueOnce(new Response("rate limited", { status: 429 }))
      .mockResolvedValueOnce(new Response("rate limited", { status: 429 }))
      .mockResolvedValueOnce(new Response("rate limited", { status: 429 }))
      .mockResolvedValueOnce(new Response("rate limited", { status: 429 }))
      .mockResolvedValueOnce(new Response("rate limited", { status: 429 }))
      // Fallback to Gemini succeeds
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify({ rephrased: "Simpler question?" }) }] } }],
          })
        )
      );
    vi.stubGlobal("fetch", request);

    // Avoid long backoff waits by mocking setTimeout to resolve immediately
    const origSetTimeout = globalThis.setTimeout;
    vi.stubGlobal(
      "setTimeout",
      ((fn: (...args: unknown[]) => void) => origSetTimeout(fn, 0)) as typeof setTimeout
    );

    const result = await callJson<{ rephrased: string }>({
      model: MODELS.fast,
      system: "Rephrase",
      user: "Complex question?",
      schemaName: "clarification",
      schema: { type: "object", properties: { rephrased: { type: "string" } }, required: ["rephrased"] },
    });

    expect(result).toEqual({ rephrased: "Simpler question?" });
    const lastUrl = String(request.mock.calls[request.mock.calls.length - 1][0]);
    expect(lastUrl).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent"
    );
  });

  it("transcribes audio via Gemini API when Forge credentials are not configured", async () => {
    vi.stubEnv("MANUS_API_URL", "");
    vi.stubEnv("MANUS_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    vi.stubEnv("GEMINI_FAST_MODEL", "gemini-3.5-flash-lite");

    const request = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: JSON.stringify({ text: "We used PostgreSQL with an outbox table.", language: "en" }) }],
              },
            },
          ],
        })
      )
    );
    vi.stubGlobal("fetch", request);

    const result = await transcribeAnswer(Buffer.from("fake-audio-bytes"), "audio/webm;codecs=opus");
    expect(result).toEqual({
      text: "We used PostgreSQL with an outbox table.",
      confidence: null,
      language: "en",
      duration: null,
      sttModel: "gemini-3.5-flash-lite",
    });

    const [url, init] = request.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent"
    );
    const body = JSON.parse(String(init.body));
    expect(body.contents[0].parts[1].inlineData).toEqual({
      mimeType: "audio/webm",
      data: Buffer.from("fake-audio-bytes").toString("base64"),
    });
  });

  it("fails over to fallback Gemini models when primary model returns 503", async () => {
    vi.stubEnv("MANUS_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    vi.stubEnv("GEMINI_MODEL", "gemini-4-hydrogen");
    vi.stubEnv("GEMINI_FAST_MODEL", "gemini-3.5-flash-lite");

    const origSetTimeout = globalThis.setTimeout;
    vi.stubGlobal(
      "setTimeout",
      ((fn: (...args: unknown[]) => void) => origSetTimeout(fn, 0)) as typeof setTimeout
    );

    const request = vi
      .fn()
      // primary model returns 503 twice
      .mockResolvedValueOnce(new Response("high demand", { status: 503 }))
      .mockResolvedValueOnce(new Response("high demand", { status: 503 }))
      // fallback model gemini-3.5-flash-lite succeeds
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify({ ok: true }) }] } }],
          })
        )
      );
    vi.stubGlobal("fetch", request);

    const result = await callJson<{ ok: boolean }>({
      model: MODELS.main,
      system: "Return JSON",
      user: "Ping",
      schemaName: "ping",
      schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] },
    });

    expect(result).toEqual({ ok: true });
    expect(request).toHaveBeenCalledTimes(3);
    expect(String(request.mock.calls[0][0])).toContain("/models/gemini-4-hydrogen:generateContent");
    expect(String(request.mock.calls[2][0])).toContain("/models/gemini-3.5-flash-lite:generateContent");
  });

  it("preserves the readable Gemini error message when all models fail with 503", async () => {
    vi.stubEnv("MANUS_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    vi.stubEnv("GEMINI_MODEL", "gemini-4-hydrogen");
    vi.stubEnv("GEMINI_FAST_MODEL", "gemini-3.5-flash-lite");

    const origSetTimeout = globalThis.setTimeout;
    vi.stubGlobal(
      "setTimeout",
      ((fn: (...args: unknown[]) => void) => origSetTimeout(fn, 0)) as typeof setTimeout
    );

    const errJson = JSON.stringify({
      error: { code: 503, message: "This model is currently experiencing high demand.", status: "UNAVAILABLE" },
    });
    const request = vi.fn().mockImplementation(async () => new Response(errJson, { status: 503 }));
    vi.stubGlobal("fetch", request);

    await expect(
      callJson({
        model: MODELS.main,
        system: "Return JSON",
        user: "Ping",
        schemaName: "ping",
        schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] },
      })
    ).rejects.toThrow("Gemini API request failed (503): UNAVAILABLE: This model is currently experiencing high demand.");
  });
});
