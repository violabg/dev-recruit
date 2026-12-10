/**
 * Tests for AI Service Streaming
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@ai-sdk/groq", () => ({
  groq: vi.fn((modelId: string) => `groq:${modelId}`),
}));

function makeStreamResult(chunks: string[]) {
  return {
    textStream: (async function* () {
      for (const chunk of chunks) {
        yield chunk;
      }
    })(),
    text: Promise.resolve(chunks.join("")),
  };
}

vi.mock("ai", () => ({
  gateway: vi.fn((modelId: string) => `gateway:${modelId}`),
  streamText: vi.fn(() =>
    makeStreamResult(["Generated ", "description ", "text"]),
  ),
  APICallError: { isInstance: () => false },
  NoObjectGeneratedError: class NoObjectGeneratedError extends Error {},
  Output: {
    object: vi.fn((config) => config),
  },
  wrapLanguageModel: vi.fn((config) => config.model),
}));

vi.mock("@/lib/utils", () => ({
  isDevelopment: false,
}));

vi.mock("@/lib/services/ai/prompts", () => ({
  buildPositionDescriptionPrompt: vi.fn().mockReturnValue("mock prompt"),
}));

vi.mock("@/lib/services/logger", () => ({
  aiLogger: { warn: vi.fn(), error: vi.fn() },
}));

import { resetGatewayCooldown } from "@/lib/services/ai/generate";
import { LLM_MODELS } from "@/lib/services/ai/models";
import { buildPositionDescriptionPrompt } from "@/lib/services/ai/prompts";
import { streamPositionDescription } from "@/lib/services/ai/streaming";
import { AIErrorCode, AIGenerationError } from "@/lib/services/ai/types";
import { gateway, streamText } from "ai";

describe("streamPositionDescription", () => {
  beforeEach(() => {
    resetGatewayCooldown();
    vi.stubEnv("AI_GATEWAY_API_KEY", "test-gateway-key");
    vi.mocked(streamText).mockReset();
    vi.mocked(streamText).mockImplementation(
      () => makeStreamResult(["Generated ", "description ", "text"]) as any,
    );
    vi.mocked(gateway).mockClear();
  });

  it("should call streamText with Vercel AI Gateway Beam 1.0 Contributor by default", async () => {
    const params = {
      title: "Frontend Developer",
      experienceLevel: "senior" as const,
      skills: ["React", "TypeScript"],
    };

    const result = await streamPositionDescription(params);

    expect(gateway).toHaveBeenCalledWith(LLM_MODELS.BEAM_CONTRIBUTOR);
    expect(buildPositionDescriptionPrompt).toHaveBeenCalledWith(params);
    expect(streamText).toHaveBeenCalledWith(
      expect.objectContaining({
        model: `gateway:${LLM_MODELS.BEAM_CONTRIBUTOR}`,
        prompt: "mock prompt",
        temperature: 0.7,
      }),
    );

    const text = await result.toTextStreamResponse().text();
    expect(text).toBe("Generated description text");
  });

  it("should use specific model when provided", async () => {
    const params = {
      title: "Backend Developer",
      experienceLevel: "mid" as const,
      skills: ["Node.js"],
      specificModel: LLM_MODELS.GPT_OSS_120B,
    };

    await streamPositionDescription(params);

    expect(streamText).toHaveBeenCalledWith(
      expect.objectContaining({
        model: `groq:${LLM_MODELS.GPT_OSS_120B}`,
      }),
    );
  });

  it("should fall back to Groq when Vercel AI Gateway credits run out", async () => {
    vi.mocked(streamText).mockImplementation((opts: any) => {
      if (opts.model === `gateway:${LLM_MODELS.BEAM_CONTRIBUTOR}`) {
        return {
          textStream: (async function* () {
            opts.onError?.({
              error: Object.assign(new Error("Free credits exhausted"), {
                statusCode: 402,
              }),
            });
          })(),
        } as any;
      }
      return makeStreamResult(["Groq ", "fallback"]) as any;
    });

    const result = await streamPositionDescription({
      title: "Developer",
      experienceLevel: "junior" as const,
      skills: ["JavaScript"],
    });

    const text = await result.toTextStreamResponse().text();
    expect(text).toBe("Groq fallback");
    expect(vi.mocked(streamText).mock.calls.map((c) => c[0].model)).toEqual([
      `gateway:${LLM_MODELS.BEAM_CONTRIBUTOR}`,
      `groq:${LLM_MODELS.GPT_OSS_120B}`,
    ]);
  });

  it("should return stream result with textStream and toTextStreamResponse", async () => {
    const result = await streamPositionDescription({
      title: "Developer",
      experienceLevel: "junior" as const,
      skills: ["JavaScript"],
    });

    expect(result).toBeDefined();
    expect(result.textStream).toBeDefined();
    expect(typeof result.toTextStreamResponse).toBe("function");
  });

  it("should throw AIGenerationError when every model fails", async () => {
    vi.mocked(streamText).mockImplementation(() => {
      throw new Error("Stream error");
    });

    const params = {
      title: "Developer",
      experienceLevel: "mid" as const,
      skills: ["Python"],
    };

    await expect(streamPositionDescription(params)).rejects.toThrow(
      AIGenerationError,
    );
  });

  it("should include original error in AIGenerationError details", async () => {
    const originalError = new Error("Network failure");
    vi.mocked(streamText).mockImplementation(() => {
      throw originalError;
    });

    const params = {
      title: "Developer",
      experienceLevel: "mid" as const,
      skills: ["Java"],
    };

    try {
      await streamPositionDescription(params);
      expect.fail("Should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(AIGenerationError);
      expect((error as AIGenerationError).code).toBe(
        AIErrorCode.GENERATION_FAILED,
      );
      expect((error as AIGenerationError).details?.originalError).toBe(
        "Network failure",
      );
    }
  });

  it("should handle non-Error thrown values", async () => {
    vi.mocked(streamText).mockImplementation(() => {
      throw "string error";
    });

    const params = {
      title: "Developer",
      experienceLevel: "mid" as const,
      skills: ["Go"],
    };

    try {
      await streamPositionDescription(params);
      expect.fail("Should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(AIGenerationError);
      expect((error as AIGenerationError).details?.originalError).toBe(
        "string error",
      );
    }
  });
});
