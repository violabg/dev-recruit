/**
 * AI model catalogue and selection.
 *
 * Plain constants and pure functions only, so this module is safe to import
 * from client components (model pickers) as well as from the server.
 */

// Available LLM models with their capabilities.
// Primary text provider: Vercel AI Gateway (Beam 1.0 Contributor, free tier $0/M).
// Fallback text + audio provider: Groq free plan (30 RPM · 1K RPD · 8K TPM · 200K TPD).
export const LLM_MODELS = {
  // ============================================================================
  // VERCEL AI GATEWAY (PRIMARY)
  // ============================================================================

  // Reflection Beam 1.0 Contributor via Vercel AI Gateway - free-tier reasoning & coding MoE (501B / 23B active)
  // Context: 1M, Output: 131K, tool-use & strict JSON-schema outputs
  // Primary default model for all text/structured tasks and the UI assistant
  BEAM_CONTRIBUTOR: "reflection/beam-contributor",

  // NVIDIA Nemotron 3.5 Super VL via Vercel AI Gateway - fast, low-cost, no-prompt-training
  // Selectable manually when speed + privacy on the $5 free-tier credit is needed
  NEMOTRON_3_5_SUPER_VL: "nvidia/nemotron-3.5-super-vl",

  // Amazon Ergo 1.0 via Vercel AI Gateway (Bedrock) - frontier MoE (1.1T / 55B active), ZDR / no-prompt-training
  // Context: 1M, Output: 131K; selectable manually for heavier reasoning / evaluation tasks
  ERGO_1_0: "amazon/ergo-1.0",

  // ============================================================================
  // GROQ FREE PLAN (FALLBACK & AUDIO)
  // ============================================================================

  // OpenAI GPT-OSS 120B - strongest reasoning model on Groq
  // Context: 131K, Output: 65K, Speed: ~500 tps, strict JSON-schema outputs
  // First fallback when Vercel AI Gateway credits run out or fail
  GPT_OSS_120B: "openai/gpt-oss-120b",

  // OpenAI GPT-OSS 20B - same family, about 2x faster
  // Context: 131K, Output: 65K, Speed: ~1000 tps, strict JSON-schema outputs
  // Second Groq fallback
  GPT_OSS_20B: "openai/gpt-oss-20b",

  // Audio transcription (kept on Groq free plan)
  WHISPER_LARGE_V3: "whisper-large-v3", // Highest accuracy
  WHISPER_LARGE_V3_TURBO: "whisper-large-v3-turbo", // Faster, used for exercise attempts

  // ============================================================================
  // GROQ PREVIEW MODELS - may be discontinued by Groq at short notice
  // ============================================================================

  // Alibaba Qwen3.8 27B - strong multilingual model (different family:
  // useful fallback when GPT-OSS is rate limited)
  // Context: 131K, Output: 16K, Speed: ~450 tps, strict JSON-schema outputs
  QWEN3_8_27B: "qwen/qwen3.8-27b",

  // Safety / moderation
  GPT_OSS_SAFEGUARD_20B: "openai/gpt-oss-safeguard-20b", // Policy-based moderation
  LLAMA_PROMPT_GUARD_2_22M: "meta-llama/llama-prompt-guard-2-22m", // Prompt-injection check, ctx 512
  LLAMA_PROMPT_GUARD_2_86M: "meta-llama/llama-prompt-guard-2-86m", // Prompt-injection check, ctx 512
} as const;

export type AIProvider = "gateway" | "groq";

const GATEWAY_MODEL_IDS: ReadonlySet<string> = new Set([
  LLM_MODELS.BEAM_CONTRIBUTOR,
  LLM_MODELS.NEMOTRON_3_5_SUPER_VL,
  LLM_MODELS.ERGO_1_0,
]);

/**
 * Returns the provider backing a model id.
 * Models routed through Vercel AI Gateway are listed explicitly; all others
 * default to Groq.
 */
export const getModelProvider = (modelId: string): AIProvider => {
  return GATEWAY_MODEL_IDS.has(modelId) ? "gateway" : "groq";
};

// Default model for AI generation in forms (exercise + question generation)
export const DEFAULT_GENERATION_MODEL = LLM_MODELS.BEAM_CONTRIBUTOR;

// Task types for model selection
export type LLMTaskType =
  | "exercise_generation" // Complex exercise creation with multiple questions
  | "question_generation" // Single question creation
  | "evaluation" // Answer evaluation and scoring
  | "overall_evaluation" // Comprehensive candidate assessment
  | "resume_evaluation" // Resume-based candidate evaluation against position
  | "phase_preparation_generation" // Checklist and questions of a phase from the position description
  | "session_questions_generation" // Personalized questions of a session from the candidate's CV
  | "text_rewrite" // Better Italian form of a written or dictated text, same content
  | "simple_task"; // Basic text processing

// Type for available model names
export type LLMModelName = (typeof LLM_MODELS)[keyof typeof LLM_MODELS];

/**
 * Returns an array of all available model names
 */
export const getAllAvailableModels = (): LLMModelName[] => {
  return Object.values(LLM_MODELS);
};

/**
 * Returns an object with model categories for easier selection
 */
export const getModelsByCategory = () => {
  return {
    production: {
      text: [
        LLM_MODELS.BEAM_CONTRIBUTOR,
        LLM_MODELS.NEMOTRON_3_5_SUPER_VL,
        LLM_MODELS.ERGO_1_0,
        LLM_MODELS.GPT_OSS_120B,
        LLM_MODELS.GPT_OSS_20B,
      ],
      audio: [LLM_MODELS.WHISPER_LARGE_V3, LLM_MODELS.WHISPER_LARGE_V3_TURBO],
    },
    preview: {
      text: [LLM_MODELS.QWEN3_8_27B],
      safety: [
        LLM_MODELS.GPT_OSS_SAFEGUARD_20B,
        LLM_MODELS.LLAMA_PROMPT_GUARD_2_22M,
        LLM_MODELS.LLAMA_PROMPT_GUARD_2_86M,
      ],
    },
  };
};

/**
 * Groq free-plan fallback chain used when the primary Vercel AI Gateway model
 * fails or runs out of credit (or when a specific Groq model fails):
 * GPT-OSS 120B first, then GPT-OSS 20B (faster), then Qwen3.8 27B (separate
 * rate-limit bucket).
 */
export const FALLBACK_MODELS: readonly LLMModelName[] = [
  LLM_MODELS.GPT_OSS_120B,
  LLM_MODELS.GPT_OSS_20B,
  LLM_MODELS.QWEN3_8_27B,
];

/**
 * Returns the optimal LLM model for a given task type.
 *
 * Defaults to Beam 1.0 Contributor via Vercel AI Gateway for all text tasks; the
 * generation/streaming layer automatically falls back to the Groq free-plan
 * chain if Gateway credits run out, the key is missing, or Gateway fails.
 *
 * @param taskType - The type of task to perform
 * @param specificModel - Optional specific model to use instead of the optimal one
 */
export const getOptimalModel = (
  taskType: LLMTaskType,
  specificModel?: string,
): string => {
  // If a specific model is provided, use it
  if (specificModel) {
    return specificModel;
  }

  switch (taskType) {
    case "exercise_generation":
    case "question_generation":
    case "evaluation":
    case "overall_evaluation":
    case "resume_evaluation":
    case "phase_preparation_generation":
    case "session_questions_generation":
    case "text_rewrite":
    case "simple_task":
    default:
      return LLM_MODELS.BEAM_CONTRIBUTOR;
  }
};
