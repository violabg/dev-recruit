/**
 * Live test of a session
 *
 * One assessment per session, created by the first "Apri test" and reused by
 * the whole panel. The token is valid only while its session is in progress.
 * Domain logic only: no Next.js import and no cache call.
 */

import prisma from "@/lib/prisma";
import type { Prisma } from "@/lib/prisma/client";
import type { SessionIdInput } from "@/lib/schemas";
import { generateAssessmentToken } from "@/lib/utils/token";
import type { Actor } from "./actor";
import type { ApplicationRef, DbClient } from "./applications";
import { UserError } from "./user-error";

/**
 * Opens the test of the session, or returns the same one on a second press.
 * Any signed-in user may open it: no panel check (one of the three checks
 * only).
 */
export async function openSessionTest(
  actor: Actor,
  input: SessionIdInput,
): Promise<
  ApplicationRef & {
    sessionId: string;
    assessmentId: string;
    token: string;
    created: boolean;
  }
> {
  void actor;

  const session = await prisma.phaseSession.findUnique({
    where: { id: input.sessionId },
    select: {
      id: true,
      status: true,
      applicationPhase: {
        select: {
          positionPhaseId: true,
          application: {
            select: { id: true, candidateId: true, positionId: true },
          },
        },
      },
    },
  });

  if (!session) {
    throw new UserError("Sessione non trovata");
  }

  if (session.status !== "in_progress") {
    throw new UserError("Il test si apre solo durante la sessione");
  }

  const quiz = await prisma.quiz.findUnique({
    where: { positionPhaseId: session.applicationPhase.positionPhaseId },
    select: { id: true },
  });

  if (!quiz) {
    throw new UserError("La fase non ha un test");
  }

  const ref: ApplicationRef = {
    applicationId: session.applicationPhase.application.id,
    candidateId: session.applicationPhase.application.candidateId,
    positionId: session.applicationPhase.application.positionId,
  };

  const existing = await prisma.assessment.findUnique({
    where: { phaseSessionId: session.id },
    select: { id: true, token: true },
  });

  if (existing) {
    return {
      ...ref,
      sessionId: session.id,
      assessmentId: existing.id,
      token: existing.token,
      created: false,
    };
  }

  const created = await prisma.assessment.create({
    data: {
      phaseSessionId: session.id,
      candidateId: ref.candidateId,
      quizId: quiz.id,
      status: "pending",
      token: await generateAssessmentToken(),
      answers: {},
    },
    select: { id: true, token: true },
  });

  return {
    ...ref,
    sessionId: session.id,
    assessmentId: created.id,
    token: created.token,
    created: true,
  };
}

/**
 * Loads the assessment of a token and refuses it unless its session is live.
 * Candidate-facing actions call this before any write.
 */
export async function assertTokenLive(
  client: DbClient,
  token: string,
): Promise<{
  id: string;
  quizId: string;
  status: string;
  startedAt: Date | null;
  answers: Prisma.JsonValue;
  timeLimit: number | null;
}> {
  const assessment = await client.assessment.findUnique({
    where: { token },
    select: {
      id: true,
      quizId: true,
      status: true,
      startedAt: true,
      answers: true,
      phaseSession: { select: { status: true } },
      quiz: { select: { timeLimit: true } },
    },
  });

  if (!assessment) {
    throw new UserError("Test non trovato");
  }

  if (
    assessment.status === "cancelled" ||
    assessment.phaseSession.status !== "in_progress"
  ) {
    throw new UserError("Il test non è più attivo");
  }

  return {
    id: assessment.id,
    quizId: assessment.quizId,
    status: assessment.status,
    startedAt: assessment.startedAt,
    answers: assessment.answers ?? null,
    timeLimit: assessment.quiz.timeLimit,
  };
}

/** Cancels the pending or in-progress test of a session; returns its id. */
export async function cancelSessionTest(
  tx: Prisma.TransactionClient,
  sessionId: string,
): Promise<string | null> {
  const assessment = await tx.assessment.findUnique({
    where: { phaseSessionId: sessionId },
    select: { id: true, status: true },
  });

  if (!assessment) return null;

  if (assessment.status === "pending" || assessment.status === "in_progress") {
    await tx.assessment.update({
      where: { id: assessment.id },
      data: { status: "cancelled" },
    });
  }

  return assessment.id;
}
