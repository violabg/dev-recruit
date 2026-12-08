"use server";

import { submitAnswerSchema } from "@/lib/schemas";
import { requireUser } from "../auth-server";
import type { Prisma } from "../prisma/client";
import {
  closeExpiredExerciseAttempt,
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

export async function startExerciseAttemptAction(token: string) {
  return runAction("startExerciseAttemptAction", async () => {
    const { exerciseAttemptId, startedAt, codebaseStartedAt } =
      await startExerciseAttempt(token);
    if (exerciseAttemptId) invalidateExerciseAttemptCache({ exerciseAttemptId });
    return {
      startedAt: startedAt.toISOString(),
      codebaseStartedAt: codebaseStartedAt?.toISOString() ?? null,
    };
  });
}

export async function startCodebaseStepAction(token: string) {
  return runAction("startCodebaseStepAction", async () => {
    const { exerciseAttemptId, codebaseStartedAt } =
      await startCodebaseStep(token);
    if (exerciseAttemptId) invalidateExerciseAttemptCache({ exerciseAttemptId });
    return { codebaseStartedAt: codebaseStartedAt.toISOString() };
  });
}

export async function submitAnswerAction(
  token: string,
  questionId: string,
  answer: Prisma.JsonValue,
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

/**
 * Close an in-progress exercise attempt whose time limit has passed, so the
 * dashboard stops showing it as running.
 */
export async function closeExpiredExerciseAttemptAction(exerciseAttemptId: string) {
  return runAction("closeExpiredExerciseAttemptAction", async () => {
    await requireUser();
    const closed = await closeExpiredExerciseAttempt(exerciseAttemptId);
    if (closed) invalidateExerciseAttemptCache({ exerciseAttemptId });
    return { closed };
  });
}
