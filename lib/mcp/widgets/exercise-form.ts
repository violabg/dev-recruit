/**
 * Exercise form widget model: the dashboard's generation defaults of the
 * position, overridden by the parameters the assistant already knows, for
 * one phase of the position.
 */

import { exerciseGenerationDefaults } from "@/lib/schemas/exercise";
import type { OpenExerciseFormInput } from "@/lib/schemas";
import { links } from "../links";
import type { ExerciseFormWidget } from "./types";

/** Tool the assistant calls with the questions it writes */
export const EXERCISE_PREVIEW_TOOL = "save_exercise_draft";

export function exerciseFormWidget(
  position: { id: string; title: string; experienceLevel: string; skills: string[] },
  phase: { id: string; name: string; type: string },
  input: OpenExerciseFormInput,
): ExerciseFormWidget {
  const defaults = exerciseGenerationDefaults(position);

  return {
    kind: "exercise-form",
    position: {
      id: position.id,
      title: position.title,
      experienceLevel: position.experienceLevel,
      skills: position.skills,
    },
    phase,
    prefill: {
      exerciseTitle: input.exerciseTitle?.trim() || defaults.exerciseTitle,
      instructions: input.instructions?.trim() || defaults.instructions || "",
      questionCount: input.questionCount ?? defaults.questionCount,
      difficulty: input.difficulty ?? defaults.difficulty,
      includeMultipleChoice: input.includeMultipleChoice ?? defaults.includeMultipleChoice,
      includeOpenQuestions: input.includeOpenQuestions ?? defaults.includeOpenQuestions,
      includeCodeSnippets: input.includeCodeSnippets ?? defaults.includeCodeSnippets,
      includeBehavioralScenarios: input.includeBehavioralScenarios ?? defaults.includeBehavioralScenarios,
      enableTimeLimit:
        input.timeLimit === undefined ? defaults.enableTimeLimit : input.timeLimit !== null,
      timeLimit: input.timeLimit ?? defaults.timeLimit,
    },
    previewTool: EXERCISE_PREVIEW_TOOL,
    url: links.phasePreparation(position.id, phase.id),
  };
}
