/**
 * Exercise attempt of a session
 *
 * One exercise attempt per session, created by the first "Apri esercizio" and reused by
 * the whole panel. The token is valid only while its session is in progress.
 * Domain logic only: no Next.js import and no cache call.
 */

import prisma from "@/lib/prisma";
import type { Prisma } from "@/lib/prisma/client";
import type { SessionIdInput } from "@/lib/schemas";
import { generateExerciseAttemptToken } from "@/lib/utils/token";
import type { Actor } from "./actor";
import {
  toApplicationRef,
  type ApplicationRef,
  type DbClient,
} from "./applications";
import { findOrThrow } from "./find-or-throw";
import { UserError } from "./user-error";
import { assertConductor } from "./access";

/**
 * Opens the exercise attempt of the session, or returns the same one on a second press.
 * Any signed-in user may open it: no panel check (one of the three checks
 * only).
 */
export async function openSessionExercise(
  actor: Actor,
  input: SessionIdInput,
): Promise<
  ApplicationRef & {
    sessionId: string;
    exerciseAttemptId: string;
    token: string;
    created: boolean;
  }
> {
  const session = await findOrThrow(
    prisma.phaseSession.findUnique({
      where: { id: input.sessionId },
      select: {
        id: true,
        status: true,
        interviewers: { select: { userId: true } },
        applicationPhase: {
          select: {
            positionPhaseId: true,
            application: {
              select: { id: true, candidateId: true, positionId: true },
            },
          },
        },
      },
    }),
    "Sessione non trovata",
  );
  await assertConductor(prisma, actor, {
    positionId: session.applicationPhase.application.positionId,
    interviewerIds: session.interviewers.map((row) => row.userId),
  });

  if (session.status !== "in_progress") {
    throw new UserError("L'esercizio si apre solo durante la sessione");
  }

  const exercise = await findOrThrow(
    prisma.exercise.findUnique({
      where: { positionPhaseId: session.applicationPhase.positionPhaseId },
      select: { id: true },
    }),
    "La fase non ha un esercizio",
  );

  const ref = toApplicationRef(session.applicationPhase.application);

  const existing = await prisma.exerciseAttempt.findUnique({
    where: { phaseSessionId: session.id },
    select: { id: true, token: true },
  });

  if (existing) {
    return {
      ...ref,
      sessionId: session.id,
      exerciseAttemptId: existing.id,
      token: existing.token,
      created: false,
    };
  }

  const created = await prisma.exerciseAttempt.create({
    data: {
      phaseSessionId: session.id,
      candidateId: ref.candidateId,
      exerciseId: exercise.id,
      status: "pending",
      token: await generateExerciseAttemptToken(),
      answers: {},
    },
    select: { id: true, token: true },
  });

  return {
    ...ref,
    sessionId: session.id,
    exerciseAttemptId: created.id,
    token: created.token,
    created: true,
  };
}

/**
 * Loads the exercise attempt of a token and refuses it unless its session is live.
 * Candidate-facing actions call this before any write.
 */
export async function assertTokenLive(
  client: DbClient,
  token: string,
): Promise<{
  id: string;
  exerciseId: string;
  status: string;
  startedAt: Date | null;
  codebaseStartedAt: Date | null;
  answers: Prisma.JsonValue;
  timeLimit: number | null;
}> {
  const exerciseAttempt = await findOrThrow(
    client.exerciseAttempt.findUnique({
      where: { token },
      select: {
        id: true,
        exerciseId: true,
        status: true,
        startedAt: true,
        codebaseStartedAt: true,
        answers: true,
        phaseSession: { select: { status: true } },
        exercise: { select: { timeLimit: true } },
      },
    }),
    "Esercizio non trovato",
  );

  if (
    exerciseAttempt.status === "cancelled" ||
    exerciseAttempt.phaseSession.status !== "in_progress"
  ) {
    throw new UserError("L'esercizio non è più attivo");
  }

  return {
    id: exerciseAttempt.id,
    exerciseId: exerciseAttempt.exerciseId,
    status: exerciseAttempt.status,
    startedAt: exerciseAttempt.startedAt,
    codebaseStartedAt: exerciseAttempt.codebaseStartedAt,
    answers: exerciseAttempt.answers ?? null,
    timeLimit: exerciseAttempt.exercise.timeLimit,
  };
}

/** Cancels the pending or in-progress exercise attempt of a session; returns its id. */
export async function cancelSessionExercise(
  tx: Prisma.TransactionClient,
  sessionId: string,
): Promise<string | null> {
  const exerciseAttempt = await tx.exerciseAttempt.findUnique({
    where: { phaseSessionId: sessionId },
    select: { id: true, status: true },
  });

  if (!exerciseAttempt) return null;

  if (exerciseAttempt.status === "pending" || exerciseAttempt.status === "in_progress") {
    await tx.exerciseAttempt.update({
      where: { id: exerciseAttempt.id },
      data: { status: "cancelled" },
    });
  }

  return exerciseAttempt.id;
}
