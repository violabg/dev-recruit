/**
 * Session feedback
 *
 * One interviewer's own record of one session: one draft per panel member,
 * created when the session starts, edited live and on the feedback page, then
 * submitted on a completed session.
 * Domain logic only: no Next.js import and no cache call.
 */

import prisma from "@/lib/prisma";
import { Prisma } from "@/lib/prisma/client";
import type {
  ApplicationPhaseStatus,
  PracticalInfo,
  SaveSessionFeedbackInput,
  SessionFeedbackStatus,
  ExerciseOutcome,
} from "@/lib/schemas";
import type { Actor } from "./actor";
import { refreshPhaseStatus } from "./application-phases";
import type { ApplicationRef } from "./applications";
import {
  assertSessionStatus,
  loadSession,
  requireSessionInterviewer,
} from "./sessions";
import { findOrThrow } from "./find-or-throw";
import { UserError } from "./user-error";

export type FeedbackDraft = {
  id: string;
  status: SessionFeedbackStatus;
  notes: string | null;
  exerciseOutcome: ExerciseOutcome | null;
  practicalInfo: PracticalInfo | null;
  items: {
    id: string;
    source: "phase" | "session";
    kind: "checklist" | "question";
    text: string;
    order: number;
    checked: boolean;
    note: string | null;
  }[];
};

/**
 * Creates one draft per panel member on start, with a snapshot of the phase
 * preparation items and the session's personalized questions. Existing drafts
 * are kept untouched.
 */
export async function createFeedbackDrafts(
  tx: Prisma.TransactionClient,
  sessionId: string,
): Promise<void> {
  const session = await findOrThrow(
    tx.phaseSession.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        applicationPhase: { select: { positionPhaseId: true } },
        interviewers: { select: { userId: true } },
        questions: {
          orderBy: { order: "asc" },
          select: { id: true, text: true },
        },
      },
    }),
    "Sessione non trovata",
  );

  const preparation = await tx.phasePreparation.findUnique({
    where: { positionPhaseId: session.applicationPhase.positionPhaseId },
    select: {
      items: {
        orderBy: { order: "asc" },
        select: { id: true, kind: true, text: true },
      },
    },
  });

  const snapshot = [
    ...(preparation?.items ?? []).map((item) => ({
      source: "phase" as const,
      sourceItemId: item.id,
      kind: item.kind,
      text: item.text,
    })),
    ...session.questions.map((question) => ({
      source: "session" as const,
      sourceItemId: question.id,
      kind: "question" as const,
      text: question.text,
    })),
  ];

  for (const interviewer of session.interviewers) {
    const existing = await tx.sessionFeedback.findUnique({
      where: {
        sessionId_interviewerId: {
          sessionId: session.id,
          interviewerId: interviewer.userId,
        },
      },
      select: { id: true },
    });

    if (existing) continue;

    await tx.sessionFeedback.create({
      data: {
        sessionId: session.id,
        interviewerId: interviewer.userId,
        items: {
          create: snapshot.map((item, order) => ({
            source: item.source,
            sourceItemId: item.sourceItemId,
            kind: item.kind,
            text: item.text,
            order,
          })),
        },
      },
    });
  }
}

function practicalInfoJson(value: PracticalInfo | undefined) {
  return value
    ? (JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue)
    : Prisma.JsonNull;
}

const toRef = (session: {
  applicationId: string;
  candidateId: string;
  positionId: string;
}): ApplicationRef => ({
  applicationId: session.applicationId,
  candidateId: session.candidateId,
  positionId: session.positionId,
});

async function ownFeedback(
  tx: Prisma.TransactionClient,
  sessionId: string,
  userId: string,
) {
  const feedback = await findOrThrow(
    tx.sessionFeedback.findUnique({
      where: {
        sessionId_interviewerId: { sessionId, interviewerId: userId },
      },
      select: { id: true, status: true },
    }),
    "La sessione non è ancora iniziata",
  );

  if (feedback.status === "submitted") {
    throw new UserError("I riscontri sono già stati inviati");
  }

  return feedback;
}

/** Saves the interviewer's draft: notes, opinion, exercise outcome, practical information, item ticks. */
export async function saveFeedbackDraft(
  actor: Actor,
  input: SaveSessionFeedbackInput,
): Promise<
  ApplicationRef & {
    sessionId: string;
    applicationPhaseId: string;
    feedbackId: string;
  }
> {
  return prisma.$transaction(async (tx) => {
    const session = await loadSession(tx, input.sessionId);
    await requireSessionInterviewer(tx, session.id, actor.userId);
    const feedback = await ownFeedback(tx, session.id, actor.userId);

    assertSessionStatus(session, ["in_progress", "completed"]);

    const data: Prisma.SessionFeedbackUpdateInput = {};
    if (input.notes !== undefined) data.notes = input.notes ?? null;
    if (input.opinion !== undefined) data.opinion = input.opinion;
    if (input.exerciseOutcome !== undefined) {
      data.exerciseOutcome = input.exerciseOutcome ?? null;
    }
    if (input.practicalInfo !== undefined) {
      data.practicalInfo = practicalInfoJson(input.practicalInfo);
    }

    await tx.sessionFeedback.update({
      where: { id: feedback.id },
      data,
    });

    for (const item of input.items) {
      await tx.sessionFeedbackItem.updateMany({
        where: { id: item.id, feedbackId: feedback.id },
        data: { checked: item.checked, note: item.note ?? null },
      });
    }

    return {
      ...toRef(session),
      sessionId: session.id,
      applicationPhaseId: session.applicationPhaseId,
      feedbackId: feedback.id,
    };
  });
}

/** Submits the interviewer's feedback on a completed session and refreshes the phase. */
export async function submitFeedback(
  actor: Actor,
  input: SaveSessionFeedbackInput,
): Promise<
  ApplicationRef & {
    sessionId: string;
    applicationPhaseId: string;
    feedbackId: string;
    phaseStatus: ApplicationPhaseStatus;
  }
> {
  return prisma.$transaction(async (tx) => {
    const session = await loadSession(tx, input.sessionId);
    await requireSessionInterviewer(tx, session.id, actor.userId);
    const feedback = await ownFeedback(tx, session.id, actor.userId);

    assertSessionStatus(
      session,
      ["completed"],
      "Puoi inviare i riscontri solo a sessione conclusa",
    );

    if (!input.opinion) {
      throw new UserError("Indica se andresti avanti con questa persona");
    }

    const hasExercise =
      (await tx.exerciseAttempt.findUnique({
        where: { phaseSessionId: session.id },
        select: { id: true },
      })) !== null ||
      (await tx.exercise.findUnique({
        where: { positionPhaseId: session.positionPhaseId },
        select: { id: true },
      })) !== null;

    if (hasExercise && !input.exerciseOutcome) {
      throw new UserError("Indica l'esito dell'esercizio");
    }

    await tx.sessionFeedback.update({
      where: { id: feedback.id },
      data: {
        notes: input.notes ?? null,
        opinion: input.opinion,
        exerciseOutcome: input.exerciseOutcome ?? null,
        practicalInfo: practicalInfoJson(input.practicalInfo),
        status: "submitted",
        submittedAt: new Date(),
      },
    });

    for (const item of input.items) {
      await tx.sessionFeedbackItem.updateMany({
        where: { id: item.id, feedbackId: feedback.id },
        data: { checked: item.checked, note: item.note ?? null },
      });
    }

    const phaseStatus = await refreshPhaseStatus(
      tx,
      session.applicationPhaseId,
    );

    return {
      ...toRef(session),
      sessionId: session.id,
      applicationPhaseId: session.applicationPhaseId,
      feedbackId: feedback.id,
      phaseStatus,
    };
  });
}
