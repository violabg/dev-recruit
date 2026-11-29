/**
 * AI Exercise Service
 *
 * Re-exports from modular AI service components.
 * This file provides backward compatibility - new code should import from '@/lib/services/ai'.
 *
 * Module structure:
 * - ai/types.ts - Type definitions and error classes
 * - ai/sanitize.ts - Input sanitization
 * - ai/retry.ts - Retry and timeout utilities
 * - ai/prompts.ts - Prompt builders for exercises and questions
 * - ai/streaming.ts - Streaming utilities
 * - ai/core.ts - Main AIExerciseService class
 */

// Re-export everything for backward compatibility
export {
  AIErrorCode,
  AIGenerationError,
  AIExerciseService,
  DEFAULT_CONFIG,
  aiExerciseService,
  sanitizeInput,
  streamPositionDescription,
  withRetry,
  withTimeout,
  type AIGenerationConfig,
  type BaseQuestionParams,
  type CodeSnippetQuestionParams,
  type GeneratePositionDescriptionParams,
  type GenerateQuestionParams,
  type GenerateExerciseParams,
  type MultipleChoiceQuestionParams,
  type OpenQuestionParams,
} from "./ai";
