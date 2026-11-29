/**
 * AI Service Module Index
 *
 * Re-exports all AI service components for convenient imports.
 *
 * Usage:
 * ```ts
 * import { aiExerciseService, streamPositionDescription, sanitizeInput } from '@/lib/services/ai';
 * ```
 */

// Core service
export { AIExerciseService, aiExerciseService } from "./core";

// Prompts
export {
  buildPositionDescriptionPrompt,
  buildQuestionPrompts,
  buildExercisePrompt,
  buildExerciseSystemPrompt,
  questionPromptBuilders,
} from "./prompts";

// Retry utilities
export { withRetry, withTimeout } from "./retry";

// Sanitization
export { redactBirthDate, sanitizeInput } from "./sanitize";

// Streaming
export { streamPositionDescription } from "./streaming";

// Types
export {
  AIErrorCode,
  AIGenerationError,
  DEFAULT_CONFIG,
  type AIGenerationConfig,
  type BaseQuestionParams,
  type CodeSnippetQuestionParams,
  type GeneratePositionDescriptionParams,
  type GenerateQuestionParams,
  type GenerateExerciseParams,
  type MultipleChoiceQuestionParams,
  type OpenQuestionParams,
} from "./types";
