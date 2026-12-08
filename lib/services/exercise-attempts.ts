/**
 * Exercise attempts, candidate side
 *
 * The exercise attempt token is the credential: it is valid only while its
 * session is in progress (`assertTokenLive`). Running out of time closes the
 * attempt as completed: the answers given before still count. Every write
 * returns the attempt id, for the caller's cache invalidation. Domain only:
 * no Next.js import.
 */

import prisma from "@/lib/prisma";
import type { Prisma } from "@/lib/prisma/client";
import {
  acceptsAnswers,
  exerciseAttemptState,
} from "@/lib/utils/exercise-attempt-utils";
import { findOrThrow } from "./find-or-throw";
import { assertTokenLive } from "./session-exercises";
import { UserError } from "./user-error";

async function closeAttempt(id: string) {
  await prisma.exerciseAttempt.update({
    where: { id },
    data: { status: "completed", completedAt: new Date() },
  });
}

/** Starts a pending attempt; an attempt already started keeps its time. */
export async function startExerciseAttempt(token: string) {
  const attempt = await assertTokenLive(prisma, token);
  if (attempt.status !== "pending") {
    return {
      exerciseAttemptId: null,
      startedAt: attempt.startedAt ?? new Date(),
    };
  }
  const startedAt = new Date();
  await prisma.exerciseAttempt.update({
    where: { id: attempt.id },
    data: { status: "in_progress", startedAt },
  });
  return { exerciseAttemptId: attempt.id, startedAt };
}

/** The attempt ran out of time while answering: it was closed. */
export class ExerciseAttemptClosedError extends UserError {
  constructor(readonly exerciseAttemptId: string) {
    super("Il tempo a disposizione è scaduto");
  }
}

/**
 * Stores one answer. A question outside the exercise is refused; an attempt
 * past its time is closed and the answer refused. The closing error carries
 * the attempt id: the attempt changed even though the answer failed.
 */
export async function submitExerciseAnswer(
  token: string,
  questionId: string,
  answer: Prisma.JsonValue,
): Promise<{ exerciseAttemptId: string }> {
  const attempt = await assertTokenLive(prisma, token);

  const exercise = await prisma.exercise.findUnique({
    where: { id: attempt.exerciseId },
    select: { exerciseQuestions: { select: { questionId: true } } },
  });
  if (!exercise?.exerciseQuestions.some((l) => l.questionId === questionId)) {
    throw new UserError("Domanda non valida per questo esercizio");
  }

  const timing = {
    status: attempt.status,
    startedAt: attempt.startedAt,
    timeLimit: attempt.timeLimit,
  };
  const state = exerciseAttemptState(timing);
  if (state === "completed" || state === "cancelled") {
    throw new UserError("L'esercizio è già concluso");
  }
  if (!acceptsAnswers(timing)) {
    await closeAttempt(attempt.id);
    throw new ExerciseAttemptClosedError(attempt.id);
  }

  const answers = (attempt.answers as Record<string, Prisma.JsonValue>) ?? {};
  await prisma.exerciseAttempt.update({
    where: { id: attempt.id },
    data: { answers: { ...answers, [questionId]: answer } },
  });
  return { exerciseAttemptId: attempt.id };
}

/**
 * Completes an attempt. An attempt already closed keeps its completion time
 * and a cancelled one is never reopened: `null` when nothing changed.
 */
export async function completeExerciseAttempt(token: string) {
  const attempt = await assertTokenLive(prisma, token);
  if (attempt.status === "completed" || attempt.status === "cancelled") {
    return null;
  }
  await closeAttempt(attempt.id);
  return attempt.id;
}

/** Closes an in-progress attempt whose time limit has passed. */
export async function closeExpiredExerciseAttempt(exerciseAttemptId: string) {
  const attempt = await findOrThrow(
    prisma.exerciseAttempt.findUnique({
      where: { id: exerciseAttemptId },
      select: {
        id: true,
        status: true,
        startedAt: true,
        exercise: { select: { timeLimit: true } },
      },
    }),
    "Esercizio non trovato",
  );
  const expired =
    exerciseAttemptState({
      status: attempt.status,
      startedAt: attempt.startedAt,
      timeLimit: attempt.exercise.timeLimit,
    }) === "expired";
  if (expired) await closeAttempt(attempt.id);
  return expired;
}
