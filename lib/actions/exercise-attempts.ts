"use server";

import { submitAnswerSchema } from "@/lib/schemas";
import { acceptsAnswers, exerciseAttemptState } from "@/lib/utils/exercise-attempt-utils";
import { requireUser } from "../auth-server";
import prisma from "../prisma";
import { Prisma } from "../prisma/client";
import { assertTokenLive } from "../services/session-exercises";
import { invalidateExerciseAttemptCache } from "../utils/cache-utils";
import { runAction, UserError } from "./run-action";

// ============================================================================
// Candidate-facing actions. Public by design: the exercise attempt token in the URL
// is the credential, so these never call requireUser(). The token is valid only
// while its session is in progress.
// ============================================================================

/** Mark an exercise attempt as completed. Running out of time ends here too. */
async function closeExerciseAttempt(exerciseAttemptId: string) {
  await prisma.exerciseAttempt.update({
    where: { id: exerciseAttemptId },
    data: { status: "completed", completedAt: new Date() },
  });
  invalidateExerciseAttemptCache({ exerciseAttemptId });
}

export async function startExerciseAttemptAction(token: string) {
  return runAction("startExerciseAttemptAction", async () => {
    const exerciseAttempt = await assertTokenLive(prisma, token);

    if (exerciseAttempt.status !== "pending") {
      return {
        startedAt:
          exerciseAttempt.startedAt?.toISOString() ?? new Date().toISOString(),
      };
    }

    const startedAt = new Date();

    await prisma.exerciseAttempt.update({
      where: { id: exerciseAttempt.id },
      data: { status: "in_progress", startedAt },
    });

    invalidateExerciseAttemptCache({ exerciseAttemptId: exerciseAttempt.id });

    return { startedAt: startedAt.toISOString() };
  });
}

export async function submitAnswerAction(
  token: string,
  questionId: string,
  answer: Prisma.JsonValue,
) {
  return runAction("submitAnswerAction", async () => {
    const parsed = submitAnswerSchema.parse({ token, questionId, answer });
    const exerciseAttempt = await assertTokenLive(prisma, parsed.token);

    const exercise = await prisma.exercise.findUnique({
      where: { id: exerciseAttempt.exerciseId },
      select: { exerciseQuestions: { select: { questionId: true } } },
    });

    if (
      !exercise?.exerciseQuestions.some(
        (link) => link.questionId === parsed.questionId,
      )
    ) {
      throw new UserError("Domanda non valida per questo esercizio");
    }

    const state = exerciseAttemptState({
      status: exerciseAttempt.status,
      startedAt: exerciseAttempt.startedAt,
      timeLimit: exerciseAttempt.timeLimit,
    });

    if (state === "completed" || state === "cancelled") {
      throw new UserError("L'esercizio è già concluso");
    }

    if (
      !acceptsAnswers({
        status: exerciseAttempt.status,
        startedAt: exerciseAttempt.startedAt,
        timeLimit: exerciseAttempt.timeLimit,
      })
    ) {
      await closeExerciseAttempt(exerciseAttempt.id);
      throw new UserError("Il tempo a disposizione è scaduto");
    }

    const currentAnswers =
      (exerciseAttempt.answers as Record<string, Prisma.JsonValue>) ?? {};

    await prisma.exerciseAttempt.update({
      where: { id: exerciseAttempt.id },
      data: {
        answers: { ...currentAnswers, [parsed.questionId]: parsed.answer },
      },
    });

    invalidateExerciseAttemptCache({ exerciseAttemptId: exerciseAttempt.id });
  });
}

export async function completeExerciseAttemptAction(token: string) {
  return runAction("completeExerciseAttemptAction", async () => {
    const exerciseAttempt = await assertTokenLive(prisma, token);

    // Already closed: keep the original completion time and never reopen a
    // cancelled exercise attempt
    if (
      exerciseAttempt.status === "completed" ||
      exerciseAttempt.status === "cancelled"
    ) {
      return;
    }

    await closeExerciseAttempt(exerciseAttempt.id);
  });
}

/**
 * Close an in-progress exercise attempt whose time limit has passed, so the
 * dashboard stops showing it as running. It ends as "completed": the answers
 * given before time ran out still count.
 */
export async function closeExpiredExerciseAttemptAction(exerciseAttemptId: string) {
  return runAction("closeExpiredExerciseAttemptAction", async () => {
    await requireUser();

    const exerciseAttempt = await prisma.exerciseAttempt.findUnique({
      where: { id: exerciseAttemptId },
      select: {
        id: true,
        status: true,
        startedAt: true,
        exercise: { select: { timeLimit: true } },
      },
    });

    if (!exerciseAttempt) {
      throw new UserError("Esercizio non trovato");
    }

    const expired =
      exerciseAttemptState({
        status: exerciseAttempt.status,
        startedAt: exerciseAttempt.startedAt,
        timeLimit: exerciseAttempt.exercise.timeLimit,
      }) === "expired";

    if (expired) {
      await closeExerciseAttempt(exerciseAttempt.id);
    }

    return { closed: expired };
  });
}
