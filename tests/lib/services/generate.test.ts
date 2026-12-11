import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<typeof import("ai")>()),
  gateway: vi.fn((modelId: string) => `gateway:${modelId}`),
  generateText: vi.fn(),
  streamText: vi.fn(),
  NoObjectGeneratedError: class NoObjectGeneratedError extends Error {},
  Output: { object: vi.fn((config) => config) },
  wrapLanguageModel: vi.fn((config) => config.model),
}));

vi.mock("@ai-sdk/groq", () => ({
  groq: vi.fn((modelId: string) => `groq:${modelId}`),
}));

vi.mock("@/lib/services/logger", () => ({
  aiLogger: { warn: vi.fn(), error: vi.fn() },
}));

import {
  describeAIError,
  generateStructured,
  isGatewayAvailable,
  isGatewayCreditOrAuthError,
  resetGatewayCooldown,
  streamTextWithFallback,
} from "@/lib/services/ai/generate";
import { FALLBACK_MODELS, LLM_MODELS } from "@/lib/services/ai/models";
import {
  AIErrorCode,
  AIGenerationError,
  DEFAULT_CONFIG,
} from "@/lib/services/ai/types";
import { APICallError, gateway, generateText, streamText } from "ai";

const schema = z.object({ value: z.string() });
const base = {
  task: "evaluation" as const,
  schema,
  system: "system",
  prompt: "prompt",
  // No backoff waits in tests
  config: { retryDelay: 0 },
};

const groqBase = {
  ...base,
  specificModel: LLM_MODELS.GPT_OSS_120B,
};

describe("generateStructured", () => {
  beforeEach(() => {
    vi.mocked(generateText).mockReset();
    vi.mocked(streamText).mockReset();
    vi.mocked(gateway).mockClear();
    resetGatewayCooldown();
    vi.stubEnv("AI_GATEWAY_API_KEY", "test-gateway-key");
  });

  it("uses Vercel AI Gateway Beam 1.0 Contributor by default without Groq providerOptions", async () => {
    vi.mocked(generateText).mockResolvedValue({
      output: { value: "ok" },
    } as any);

    await expect(generateStructured(base)).resolves.toEqual({ value: "ok" });
    expect(generateText).toHaveBeenCalledTimes(1);
    const call = vi.mocked(generateText).mock.calls[0][0] as any;
    expect(call.model).toBe(`gateway:${LLM_MODELS.BEAM_CONTRIBUTOR}`);
    expect(call.providerOptions).toBeUndefined();
  });

  it("skips Vercel AI Gateway when AI_GATEWAY_API_KEY is not set", async () => {
    vi.stubEnv("AI_GATEWAY_API_KEY", "");
    vi.stubEnv("VERCEL_OIDC_TOKEN", "");
    vi.mocked(generateText).mockResolvedValue({
      output: { value: "groq-ok" },
    } as any);

    await expect(generateStructured(base)).resolves.toEqual({
      value: "groq-ok",
    });
    expect(generateText).toHaveBeenCalledTimes(1);
    expect(vi.mocked(generateText).mock.calls[0][0].model).toBe(
      `groq:${LLM_MODELS.GPT_OSS_120B}`,
    );
  });

  it("retries the primary model before succeeding on transient errors", async () => {
    vi.mocked(generateText)
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValue({ output: { value: "ok" } } as any);

    await expect(generateStructured(base)).resolves.toEqual({ value: "ok" });

    const models = vi.mocked(generateText).mock.calls.map((c) => c[0].model);
    expect(models).toEqual([
      `gateway:${LLM_MODELS.BEAM_CONTRIBUTOR}`,
      `gateway:${LLM_MODELS.BEAM_CONTRIBUTOR}`,
    ]);
  });

  it("falls back immediately to Groq without retrying when Vercel Gateway credits run out, then stays on Groq during cooldown", async () => {
    const creditError = Object.assign(new Error("Free credits exhausted"), {
      statusCode: 402,
    });
    vi.mocked(generateText).mockImplementation(async ({ model }: any) => {
      if (model === `gateway:${LLM_MODELS.BEAM_CONTRIBUTOR}`) throw creditError;
      return { output: { value: "from-groq" } } as any;
    });

    await expect(
      generateStructured({ ...base, config: { retryDelay: 0, maxRetries: 3 } }),
    ).resolves.toEqual({ value: "from-groq" });

    // Called Gateway once (no retries on 402), then immediately Groq GPT-OSS 120B
    const firstCallModels = vi
      .mocked(generateText)
      .mock.calls.map((c) => c[0].model);
    expect(firstCallModels).toEqual([
      `gateway:${LLM_MODELS.BEAM_CONTRIBUTOR}`,
      `groq:${LLM_MODELS.GPT_OSS_120B}`,
    ]);
    expect(isGatewayAvailable()).toBe(false);

    // Second request goes straight to Groq without hitting Gateway again
    vi.mocked(generateText).mockClear();
    await expect(generateStructured(base)).resolves.toEqual({
      value: "from-groq",
    });
    expect(vi.mocked(generateText).mock.calls.map((c) => c[0].model)).toEqual([
      `groq:${LLM_MODELS.GPT_OSS_120B}`,
    ]);
  });

  it("falls back to the next model when the primary keeps failing", async () => {
    vi.mocked(generateText).mockImplementation(async ({ model }: any) => {
      if (model === `gateway:${LLM_MODELS.BEAM_CONTRIBUTOR}`) throw new Error("down");
      return { output: { value: "fallback" } } as any;
    });

    await expect(
      generateStructured({ ...base, config: { retryDelay: 0, maxRetries: 1 } }),
    ).resolves.toEqual({ value: "fallback" });

    const models = vi.mocked(generateText).mock.calls.map((c) => c[0].model);
    expect(models).toEqual([
      `gateway:${LLM_MODELS.BEAM_CONTRIBUTOR}`,
      `gateway:${LLM_MODELS.BEAM_CONTRIBUTOR}`,
      `groq:${FALLBACK_MODELS[0]}`,
    ]);
  });

  it("falls back even when a specific model was requested", async () => {
    vi.mocked(generateText).mockImplementation(async ({ model }: any) => {
      if (model === "groq:custom-model") throw new Error("down");
      return { output: { value: "fallback" } } as any;
    });

    await expect(
      generateStructured({
        ...base,
        specificModel: "custom-model",
        config: { retryDelay: 0, maxRetries: 0 },
      }),
    ).resolves.toEqual({ value: "fallback" });
  });

  it("throws AIGenerationError when every model fails", async () => {
    vi.mocked(generateText).mockRejectedValue(new Error("down"));

    await expect(
      generateStructured({ ...base, config: { retryDelay: 0, maxRetries: 0 } }),
    ).rejects.toBeInstanceOf(AIGenerationError);
    expect(generateText).toHaveBeenCalledTimes(1 + FALLBACK_MODELS.length);
  });

  it("does not fall back on filtered content", async () => {
    vi.mocked(generateText).mockRejectedValue(
      new AIGenerationError("blocked", AIErrorCode.CONTENT_FILTERED),
    );

    await expect(generateStructured(base)).rejects.toMatchObject({
      code: AIErrorCode.CONTENT_FILTERED,
    });
    expect(generateText).toHaveBeenCalledTimes(1);
  });

  it("treats an empty output as a failure", async () => {
    vi.mocked(generateText).mockResolvedValue({ output: undefined } as any);

    await expect(
      generateStructured({ ...base, config: { retryDelay: 0, maxRetries: 0 } }),
    ).rejects.toMatchObject({ code: AIErrorCode.INVALID_RESPONSE });
  });

  it("passes temperature and seed through", async () => {
    vi.mocked(generateText).mockResolvedValue({
      output: { value: "ok" },
    } as any);

    await generateStructured({ ...base, temperature: 0, seed: 42 });

    expect(vi.mocked(generateText).mock.calls[0][0]).toMatchObject({
      temperature: 0,
      seed: 42,
    });
  });

  it("passes the output budget through", async () => {
    vi.mocked(generateText).mockResolvedValue({
      output: { value: "ok" },
    } as any);

    await generateStructured({ ...base, maxOutputTokens: 16000 });

    expect(vi.mocked(generateText).mock.calls[0][0]).toMatchObject({
      maxOutputTokens: 16000,
    });
  });

  it("uses the configured output budget by default", async () => {
    vi.mocked(generateText).mockResolvedValue({
      output: { value: "ok" },
    } as any);

    await generateStructured(base);

    expect(vi.mocked(generateText).mock.calls[0][0]).toMatchObject({
      maxOutputTokens: DEFAULT_CONFIG.maxOutputTokens,
    });
  });

  it("asks for strict structured outputs with the strict schema on Groq models", async () => {
    vi.mocked(generateText).mockResolvedValue({
      output: { value: "ok" },
    } as any);

    await generateStructured(groqBase);

    const call = vi.mocked(generateText).mock.calls[0][0] as any;
    expect(call.providerOptions).toEqual({
      groq: { structuredOutputs: true, strictJsonSchema: true },
    });
    const sent = await call.output.schema.jsonSchema;
    expect(sent).toMatchObject({
      required: ["value"],
      additionalProperties: false,
    });
  });

  it("retries the same Groq model in JSON mode when strict mode is refused", async () => {
    vi.mocked(generateText)
      .mockRejectedValueOnce(
        new APICallError({
          message: "invalid schema",
          url: "https://api.groq.com",
          requestBodyValues: {},
          statusCode: 400,
        }),
      )
      .mockResolvedValue({ output: { value: "json" } } as any);

    await expect(generateStructured(groqBase)).resolves.toEqual({
      value: "json",
    });

    const calls = vi.mocked(generateText).mock.calls.map((c) => c[0] as any);
    expect(calls).toHaveLength(2);
    expect(calls[1].model).toBe(calls[0].model);
    expect(calls[1].providerOptions).toEqual({
      groq: { structuredOutputs: false },
    });
    expect(calls[1].output.schema).toBe(schema);
  });

  it("retries strict mode once when the generated JSON is invalid", async () => {
    const invalidJson = () =>
      new APICallError({
        message: "Failed to generate JSON. Please adjust your prompt.",
        url: "https://api.groq.com",
        requestBodyValues: {},
        statusCode: 400,
        responseBody: JSON.stringify({
          error: { code: "json_validate_failed" },
        }),
      });

    vi.mocked(generateText)
      .mockRejectedValueOnce(invalidJson())
      .mockResolvedValue({ output: { value: "ok" } } as any);

    await expect(generateStructured(groqBase)).resolves.toEqual({
      value: "ok",
    });

    const modes = vi
      .mocked(generateText)
      .mock.calls.map(
        (c) => (c[0] as any).providerOptions.groq.structuredOutputs,
      );
    expect(modes).toEqual([true, true]);
  });

  it("falls back to JSON mode when the strict retry fails too", async () => {
    const invalidJson = () =>
      new APICallError({
        message: "Failed to generate JSON. Please adjust your prompt.",
        url: "https://api.groq.com",
        requestBodyValues: {},
        statusCode: 400,
        responseBody: JSON.stringify({
          error: { code: "json_validate_failed" },
        }),
      });

    vi.mocked(generateText)
      .mockRejectedValueOnce(invalidJson())
      .mockRejectedValueOnce(invalidJson())
      .mockResolvedValue({ output: { value: "json" } } as any);

    await expect(generateStructured(groqBase)).resolves.toEqual({
      value: "json",
    });

    const modes = vi
      .mocked(generateText)
      .mock.calls.map(
        (c) => (c[0] as any).providerOptions.groq.structuredOutputs,
      );
    expect(modes).toEqual([true, true, false]);
  });

  it("does not switch to JSON mode for other provider errors", async () => {
    vi.mocked(generateText).mockRejectedValue(
      new APICallError({
        message: "rate limited",
        url: "https://api.groq.com",
        requestBodyValues: {},
        statusCode: 429,
      }),
    );

    await expect(
      generateStructured({
        ...groqBase,
        config: { retryDelay: 0, maxRetries: 0 },
      }),
    ).rejects.toThrow();

    const modes = vi
      .mocked(generateText)
      .mock.calls.map(
        (c) => (c[0] as any).providerOptions.groq.structuredOutputs,
      );
    expect(modes.every(Boolean)).toBe(true);
  });
});

describe("streamTextWithFallback", () => {
  beforeEach(() => {
    vi.mocked(streamText).mockReset();
    resetGatewayCooldown();
    vi.stubEnv("AI_GATEWAY_API_KEY", "test-gateway-key");
  });

  it("streams from Vercel AI Gateway when available", async () => {
    vi.mocked(streamText).mockReturnValue({
      textStream: (async function* () {
        yield "Hello ";
        yield "world";
      })(),
    } as any);

    const res = await streamTextWithFallback({
      task: "simple_task",
      prompt: "hi",
    });

    const chunks: string[] = [];
    for await (const c of res.textStream) chunks.push(c);

    expect(chunks.join("")).toBe("Hello world");
    expect(vi.mocked(streamText).mock.calls[0][0].model).toBe(
      `gateway:${LLM_MODELS.BEAM_CONTRIBUTOR}`,
    );
  });

  it("falls back to Groq when Gateway fails via onError (402 credits exhausted) before emitting text", async () => {
    vi.mocked(streamText).mockImplementation((opts: any) => {
      if (opts.model === `gateway:${LLM_MODELS.BEAM_CONTRIBUTOR}`) {
        return {
          textStream: (async function* () {
            opts.onError?.({
              error: Object.assign(new Error("Insufficient credits"), {
                statusCode: 402,
              }),
            });
          })(),
        } as any;
      }

      return {
        textStream: (async function* () {
          yield "Fallback ";
          yield "text";
        })(),
      } as any;
    });

    const res = await streamTextWithFallback({
      task: "resume_evaluation",
      prompt: "evaluate",
    });

    const response = res.toTextStreamResponse();
    await expect(response.text()).resolves.toBe("Fallback text");
    expect(vi.mocked(streamText).mock.calls.map((c) => c[0].model)).toEqual([
      `gateway:${LLM_MODELS.BEAM_CONTRIBUTOR}`,
      `groq:${LLM_MODELS.GPT_OSS_120B}`,
    ]);
    expect(isGatewayAvailable()).toBe(false);
  });
});

describe("streamTextWithFallback with a schema", () => {
  const streamParams = {
    task: "resume_evaluation" as const,
    prompt: "evaluate",
    schema,
    specificModel: LLM_MODELS.GPT_OSS_120B,
    fallbackModels: [],
  };

  beforeEach(() => {
    vi.mocked(streamText).mockReset();
    resetGatewayCooldown();
    vi.stubEnv("AI_GATEWAY_API_KEY", "test-gateway-key");
  });

  it("streams the JSON text and resolves the validated output", async () => {
    vi.mocked(streamText).mockReturnValue({
      textStream: (async function* () {
        yield "{\"value\":";
        yield "\"ok\"}";
      })(),
      output: Promise.resolve({ value: "ok" }),
    } as any);

    const res = await streamTextWithFallback(streamParams);

    const chunks: string[] = [];
    for await (const c of res.textStream) chunks.push(c);

    expect(chunks.join("")).toBe("{\"value\":\"ok\"}");
    await expect(res.output).resolves.toEqual({ value: "ok" });
    const call = vi.mocked(streamText).mock.calls[0][0] as any;
    expect(call.output).toBeDefined();
    expect(call.providerOptions.groq.structuredOutputs).toBe(true);
  });

  it("asks the same model again in JSON mode when strict output is refused", async () => {
    vi.mocked(streamText).mockImplementation((opts: any) => {
      if (opts.providerOptions.groq.structuredOutputs) {
        return {
          textStream: (async function* () {
            opts.onError?.({
              error: Object.assign(new Error("Bad request"), { statusCode: 400 }),
            });
          })(),
          output: new Promise(() => {}),
        } as any;
      }
      return {
        textStream: (async function* () {
          yield "{\"value\":\"json\"}";
        })(),
        output: Promise.resolve({ value: "json" }),
      } as any;
    });

    const res = await streamTextWithFallback(streamParams);
    for await (const _ of res.textStream) void _;

    await expect(res.output).resolves.toEqual({ value: "json" });
    const calls = vi.mocked(streamText).mock.calls.map((c) => c[0] as any);
    expect(calls.map((c) => c.model)).toEqual([
      `groq:${LLM_MODELS.GPT_OSS_120B}`,
      `groq:${LLM_MODELS.GPT_OSS_120B}`,
    ]);
    expect(calls.map((c) => c.providerOptions.groq.structuredOutputs)).toEqual([
      true,
      false,
    ]);
  });

  it("rejects the output when the streamed text does not match the schema", async () => {
    vi.mocked(streamText).mockReturnValue({
      textStream: (async function* () {
        yield "non json";
      })(),
      output: Promise.reject(new Error("No object generated")),
    } as any);

    const res = await streamTextWithFallback(streamParams);
    for await (const _ of res.textStream) void _;

    await expect(res.output).rejects.toThrow("No object generated");
  });
});

describe("isGatewayCreditOrAuthError", () => {
  it("recognizes 402/401/403 status codes and credit exhaustion messages", () => {
    expect(isGatewayCreditOrAuthError({ statusCode: 402 })).toBe(true);
    expect(isGatewayCreditOrAuthError({ statusCode: 401 })).toBe(true);
    expect(isGatewayCreditOrAuthError({ statusCode: 403 })).toBe(true);
    expect(
      isGatewayCreditOrAuthError(
        new Error("Customer has insufficient credits"),
      ),
    ).toBe(true);
    expect(
      isGatewayCreditOrAuthError(
        new Error("Free tier users do not have access to this model."),
      ),
    ).toBe(true);
    expect(isGatewayCreditOrAuthError({ statusCode: 429 })).toBe(false);
    expect(isGatewayCreditOrAuthError(new Error("network timeout"))).toBe(
      false,
    );
  });
});

describe("describeAIError", () => {
  it("explains rate limits", () => {
    expect(describeAIError(new Error("Rate limit exceeded"))).toContain(
      "Limite di richieste",
    );
  });

  it("explains timeouts", () => {
    expect(
      describeAIError(new AIGenerationError("t", AIErrorCode.TIMEOUT)),
    ).toContain("non ha risposto in tempo");
  });

  it("falls back to a generic message", () => {
    expect(describeAIError(new Error("x"))).toContain("non disponibile");
  });
});
