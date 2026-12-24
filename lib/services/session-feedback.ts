/**
 * Session feedback
 *
 * One interviewer's own record of one session: one draft per panel member,
 * created when the session starts, edited live and on the feedback page, then
 * submitted on a completed session.
 * Domain logic only: no Next.js import and no cache call.
 */

import type { Contract } from "@/lib/prisma/contract";
import type { MutationUpdateInput } from "@prisma/orm-postgres/orm-client";
import { db, type DbTransaction } from "@/lib/db";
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
  tx: DbTransaction,
  sessionId: string,
): Promise<void> {
  const session = await findOrThrow(
    tx.orm.public.PhaseSession.where({ id: sessionId })
      .select("id")
      .include("applicationPhase", (p) => p.select("positionPhaseId"))
      .include("interviewers", (s) => s.select("userId"))
      .include("questions", (s) =>
        s.select("id", "text").orderBy((s) => s.order.asc()),
      )
      .first(),
    "Sessione non trovata",
  );

  const preparation = await tx.orm.public.PhasePreparation.where({
    positionPhaseId: session.applicationPhase.positionPhaseId,
  })
    .select("id")
    .include("items", (p) =>
      p.select("id", "kind", "text").orderBy((p) => p.order.asc()),
    )
    .first();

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

  const items = snapshot.map((item, order) => ({
    source: item.source,
    sourceItemId: item.sourceItemId,
    kind: item.kind,
    text: item.text,
    order,
  }));

  for (const interviewer of session.interviewers) {
    const existing = await tx.orm.public.SessionFeedback.where({
      sessionId: session.id,
      interviewerId: interviewer.userId,
    })
      .select("id")
      .first();

    if (existing) continue;

    await tx.orm.public.SessionFeedback.create({
      sessionId: session.id,
      interviewerId: interviewer.userId,
      // The client refuses a nested create without rows
      ...(items.length > 0 && { items: (rows) => rows.create(items) }),
    });
  }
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
  tx: DbTransaction,
  sessionId: string,
  userId: string,
) {
  const feedback = await findOrThrow(
    tx.orm.public.SessionFeedback.where({ sessionId, interviewerId: userId })
      .select("id", "status")
      .first(),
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
  return db.transaction(async (tx) => {
    const session = await loadSession(tx, input.sessionId);
    await requireSessionInterviewer(tx, session.id, actor.userId);
    const feedback = await ownFeedback(tx, session.id, actor.userId);

    assertSessionStatus(session, ["in_progress", "completed"]);

    const data: MutationUpdateInput<Contract, "SessionFeedback"> = {};
    if (input.notes !== undefined) data.notes = input.notes ?? null;
    if (input.opinion !== undefined) data.opinion = input.opinion;
    if (input.exerciseOutcome !== undefined) {
      data.exerciseOutcome = input.exerciseOutcome ?? null;
    }
    if (input.practicalInfo !== undefined) {
      data.practicalInfo = input.practicalInfo ?? null;
    }

    await tx.orm.public.SessionFeedback.where({ id: feedback.id }).updateFirst(
      data,
    );

    for (const item of input.items) {
      await tx.orm.public.SessionFeedbackItem.where({
        id: item.id,
        feedbackId: feedback.id,
      }).updateAndCount({ checked: item.checked, note: item.note ?? null });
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
  return db.transaction(async (tx) => {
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
      (await tx.orm.public.ExerciseAttempt.where({ phaseSessionId: session.id })
        .select("id")
        .first()) !== null ||
      (await tx.orm.public.Exercise.where({
        positionPhaseId: session.positionPhaseId,
      })
        .select("id")
        .first()) !== null;

    if (hasExercise && !input.exerciseOutcome) {
      throw new UserError("Indica l'esito dell'esercizio");
    }

    await tx.orm.public.SessionFeedback.where({ id: feedback.id }).updateFirst({
      notes: input.notes ?? null,
      opinion: input.opinion,
      exerciseOutcome: input.exerciseOutcome ?? null,
      practicalInfo: input.practicalInfo ?? null,
      status: "submitted",
      submittedAt: new Date(),
    });

    for (const item of input.items) {
      await tx.orm.public.SessionFeedbackItem.where({
        id: item.id,
        feedbackId: feedback.id,
      }).updateAndCount({ checked: item.checked, note: item.note ?? null });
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
