/**
 * AI Service Streaming
 *
 * Streaming utilities for AI-generated content like position descriptions.
 */

import { streamTextWithFallback } from "./generate";
import { buildPositionDescriptionPrompt } from "./prompts";
import {
  AIErrorCode,
  AIGenerationError,
  GeneratePositionDescriptionParams,
} from "./types";

/**
 * Stream a position description from the AI model (Vercel AI Gateway primary,
 * automatic fallback to Groq).
 */
export async function streamPositionDescription(
  params: GeneratePositionDescriptionParams
) {
  try {
    const prompt = buildPositionDescriptionPrompt(params);

    return await streamTextWithFallback({
      task: "simple_task",
      prompt,
      specificModel: params.specificModel,
      temperature: 0.7,
    });
  } catch (error) {
    throw new AIGenerationError(
      "Failed to stream position description",
      AIErrorCode.GENERATION_FAILED,
      {
        originalError: error instanceof Error ? error.message : String(error),
      }
    );
  }
}
