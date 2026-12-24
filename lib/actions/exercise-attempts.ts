"use server";

import type { JsonValue } from "@/lib/db-types";
import { submitAnswerSchema } from "@/lib/schemas";
import { refresh } from "next/cache";
import {
  completeExerciseAttempt,
  ExerciseAttemptClosedError,
  startCodebaseStep,
  startExerciseAttempt,
  submitExerciseAnswer,
} from "../services/exercise-attempts";
import { invalidateExerciseAttemptCache } from "../utils/cache-utils";
import { runAction } from "./run-action";

// ============================================================================
// Candidate-facing actions. Public by design: the exercise attempt token in the URL
// is the credential, so these never call requireUser().
// ============================================================================

// Each start answers with the page again: only then does it hold what has started,
// the questions or the material of the codebase step.
export async function startExerciseAttemptAction(token: string) {
  return runAction("startExerciseAttemptAction", async () => {
    const { exerciseAttemptId } = await startExerciseAttempt(token);
    if (exerciseAttemptId) invalidateExerciseAttemptCache({ exerciseAttemptId });
    // Also when it had already started, in another tab: this page still shows the start
    refresh();
  });
}

export async function startCodebaseStepAction(token: string) {
  return runAction("startCodebaseStepAction", async () => {
    const { exerciseAttemptId } = await startCodebaseStep(token);
    if (exerciseAttemptId) invalidateExerciseAttemptCache({ exerciseAttemptId });
    refresh();
  });
}

export async function submitAnswerAction(
  token: string,
  questionId: string,
  answer: JsonValue,
) {
  return runAction("submitAnswerAction", async () => {
    const parsed = submitAnswerSchema.parse({ token, questionId, answer });
    try {
      invalidateExerciseAttemptCache(
        await submitExerciseAnswer(parsed.token, parsed.questionId, parsed.answer),
      );
    } catch (error) {
      if (error instanceof ExerciseAttemptClosedError) {
        invalidateExerciseAttemptCache({
          exerciseAttemptId: error.exerciseAttemptId,
        });
      }
      throw error;
    }
  });
}

export async function completeExerciseAttemptAction(token: string) {
  return runAction("completeExerciseAttemptAction", async () => {
    const exerciseAttemptId = await completeExerciseAttempt(token);
    if (exerciseAttemptId) invalidateExerciseAttemptCache({ exerciseAttemptId });
  });
}
