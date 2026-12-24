/**
 * Unit tests for lib/utils.ts
 *
 * Tests utility functions like getInitials.
 */

import {
  DEFAULT_GENERATION_MODEL,
  FALLBACK_MODELS,
  getModelProvider,
  getOptimalModel,
  LLM_MODELS,
} from "@/lib/services/ai/models";
import { getInitials } from "@/lib/utils";
import { describe, expect, it } from "vitest";

describe("getInitials", () => {
  it("should return initials from full name", () => {
    expect(getInitials("Mario Rossi")).toBe("MR");
  });

  it("should handle single name", () => {
    expect(getInitials("Mario")).toBe("M");
  });

  it("should handle multiple names", () => {
    expect(getInitials("Mario Giuseppe Rossi")).toBe("MGR");
  });

  it("should return U for null", () => {
    expect(getInitials(null)).toBe("U");
  });

  it("should return U for undefined", () => {
    expect(getInitials(undefined)).toBe("U");
  });

  it("should uppercase the initials", () => {
    expect(getInitials("mario rossi")).toBe("MR");
  });
});

describe("LLM_MODELS", () => {
  it("should contain Vercel AI Gateway primary and Groq fallback models", () => {
    expect(LLM_MODELS.BEAM_CONTRIBUTOR).toBe("reflection/beam-contributor");
    expect(LLM_MODELS.NEMOTRON_3_5_SUPER_VL).toBe(
      "nvidia/nemotron-3.5-super-vl",
    );
    expect(LLM_MODELS.ERGO_1_0).toBe("amazon/ergo-1.0");
    expect(LLM_MODELS.GPT_OSS_120B).toBe("openai/gpt-oss-120b");
    expect(LLM_MODELS.GPT_OSS_20B).toBe("openai/gpt-oss-20b");
    expect(LLM_MODELS.QWEN3_8_27B).toBe("qwen/qwen3.8-27b");
    expect(DEFAULT_GENERATION_MODEL).toBe(LLM_MODELS.BEAM_CONTRIBUTOR);
  });

  it("should map models to the right provider", () => {
    expect(getModelProvider(LLM_MODELS.BEAM_CONTRIBUTOR)).toBe("gateway");
    expect(getModelProvider(LLM_MODELS.NEMOTRON_3_5_SUPER_VL)).toBe("gateway");
    expect(getModelProvider(LLM_MODELS.ERGO_1_0)).toBe("gateway");
    expect(getModelProvider(LLM_MODELS.GPT_OSS_120B)).toBe("groq");
    expect(getModelProvider(LLM_MODELS.GPT_OSS_20B)).toBe("groq");
    expect(getModelProvider(LLM_MODELS.QWEN3_8_27B)).toBe("groq");
  });

  it("should have whisper models", () => {
    expect(LLM_MODELS.WHISPER_LARGE_V3).toBe("whisper-large-v3");
    expect(LLM_MODELS.WHISPER_LARGE_V3_TURBO).toBe("whisper-large-v3-turbo");
  });

  it("should not map two keys to the same model id", () => {
    const ids = Object.values(LLM_MODELS);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("getOptimalModel", () => {
  it("should default to BEAM_CONTRIBUTOR via Vercel AI Gateway for all tasks", () => {
    for (const task of [
      "exercise_generation",
      "question_generation",
      "evaluation",
      "overall_evaluation",
      "resume_evaluation",
      "phase_preparation_generation",
      "session_questions_generation",
      "simple_task",
    ] as const) {
      expect(getOptimalModel(task)).toBe(LLM_MODELS.BEAM_CONTRIBUTOR);
    }
  });

  it("should use specific model when provided", () => {
    expect(getOptimalModel("exercise_generation", "custom-model")).toBe(
      "custom-model"
    );
  });
});

describe("FALLBACK_MODELS", () => {
  it("should fall back to Groq free models, never the primary", () => {
    expect(FALLBACK_MODELS).toEqual([
      LLM_MODELS.GPT_OSS_120B,
      LLM_MODELS.GPT_OSS_20B,
      LLM_MODELS.QWEN3_8_27B,
    ]);
    expect(FALLBACK_MODELS).not.toContain(DEFAULT_GENERATION_MODEL);
  });
});
