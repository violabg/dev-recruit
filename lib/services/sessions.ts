/**
 * Sessions of an application phase
 *
 * Lifecycle of a PhaseSession: scheduling, rescheduling, start, end, cancel,
 * no-show and the personalized questions of the session.
 * Domain logic only: no Next.js import and no cache call. It throws UserError
 * for expected failures; the callers invalidate the cache.
 */

import { db } from "@/lib/db";
import { countRows } from "@/lib/db-query";
import {
  rescheduleSessionSchema,
  scheduleSessionSchema,
  sessionIdSchema,
  type SaveSessionQuestionsInput,
  type ScheduleSessionInput,
  type RescheduleSessionInput,
  type SessionIdInput,
  type SessionStatus,
} from "@/lib/schemas";
import { SESSION_TRANSITIONS } from "@/lib/utils/session-status";
import type { Actor } from "./actor";
import { refreshPhaseStatus } from "./application-phases";
import {
  isApplicationClosed,
  type ApplicationRef,
  type DbClient,
} from "./applications";
import { createFeedbackDrafts } from "./session-feedback";
import { cancelSessionExercise } from "./session-exercises";
import { findOrThrow } from "./find-or-throw";
import { UserError } from "./user-error";
import { assertNoActiveSession } from "./active-session";
import {
  assertConductor,
  assertOrganizer,
  assertSessionMember,
} from "./access";

export type SessionWithContext = {
  id: string;
  status: SessionStatus;
  applicationPhaseId: string;
  applicationId: string;
  candidateId: string;
  positionId: string;
  positionPhaseId: string;
  interviewerIds: string[];
};

/** Loads the session with its application ids or throws UserError. */
export async function loadSession(
  client: DbClient,
  sessionId: string,
): Promise<SessionWithContext> {
  const session = await findOrThrow(
    client.orm.public.PhaseSession.where({ id: sessionId })
      .select("id", "status", "applicationPhaseId")
      .include("interviewers", (s) => s.select("userId"))
      .include("applicationPhase", (p) =>
        p
          .select("applicationId", "positionPhaseId")
          .include("application", (a) => a.select("candidateId", "positionId")),
      )
      .first(),
    "Sessione non trovata",
  );

  return {
    id: session.id,
    status: session.status,
    applicationPhaseId: session.applicationPhaseId,
    applicationId: session.applicationPhase.applicationId,
    candidateId: session.applicationPhase.application.candidateId,
    positionId: session.applicationPhase.application.positionId,
    positionPhaseId: session.applicationPhase.positionPhaseId,
    interviewerIds: session.interviewers.map(
      (interviewer) => interviewer.userId,
    ),
  };
}

/** Throws UserError unless the status is one of the allowed ones. */
export function assertSessionStatus(
  session: { status: SessionStatus },
  allowed: readonly SessionStatus[],
  message = "Operazione non consentita nello stato attuale della sessione",
): void {
  if (!allowed.includes(session.status)) {
    throw new UserError(message);
  }
}

/** Check 2: only an interviewer of the session writes its feedback. */
export async function requireSessionInterviewer(
  client: DbClient,
  sessionId: string,
  userId: string,
): Promise<void> {
  await findOrThrow(
    client.orm.public.SessionInterviewer.where({ sessionId, userId })
      .select("id")
      .first(),
    "Non partecipi a questa sessione",
  );
}

/** Throws UserError when a user id is missing, banned or not eligible. */
export async function assertInterviewersExist(
  client: DbClient,
  userIds: string[],
): Promise<void> {
  const ids = [...new Set(userIds)];
  const found = await countRows(
    client.orm.public.User.where({ banned: false }).where((u) => u.id.in(ids)),
  );

  if (found !== ids.length) {
    throw new UserError(
      "Uno o più intervistatori non sono utenti dell'app",
    );
  }
}

/**
 * The interviews of an application come one after the other: a session never
 * starts in the past, nor before the end of another session of the same
 * application that was not cancelled. A held interview ends when it was
 * completed; any other at its planned end. It may start exactly when another
 * ends.
 */
async function assertSessionSlot(
  client: DbClient,
  applicationId: string,
  scheduledAt: Date,
  sessionId?: string,
): Promise<void> {
  if (scheduledAt.getTime() < Date.now()) {
    throw new UserError("La data della sessione è già passata");
  }

  const others = await client.orm.public.PhaseSession.where((s) =>
    s.applicationPhase.some({ applicationId }),
  )
    .where((s) => s.status.neq("cancelled"))
    .with((q) => sessionId && q.where((s) => s.id.neq(sessionId)))
    .select("status", "scheduledAt", "durationMinutes", "endedAt")
    .all();

  const endOf = (other: (typeof others)[number]) =>
    other.status === "completed" && other.endedAt
      ? other.endedAt.getTime()
      : other.scheduledAt.getTime() + other.durationMinutes * 60_000;

  if (others.some((other) => scheduledAt.getTime() < endOf(other))) {
    throw new UserError(
      "La sessione deve iniziare dopo la fine delle altre sessioni della candidatura",
    );
  }
}

const toRef = (session: SessionWithContext): ApplicationRef => ({
  applicationId: session.applicationId,
  candidateId: session.candidateId,
  positionId: session.positionId,
});

/**
 * Schedules a session of the current phase: one active session per phase,
 * panel of one or more existing users. The phase preparation never blocks.
 */
export async function scheduleSession(
  actor: Actor,
  input: ScheduleSessionInput,
): Promise<
  ApplicationRef & { sessionId: string; applicationPhaseId: string }
> {
  const payload = scheduleSessionSchema.parse(input);

  return db.transaction(async (tx) => {
    const phase = await tx.orm.public.ApplicationPhase.where({
      id: payload.applicationPhaseId,
    })
      .select("id", "status")
      .include("application", (a) =>
        a.select("id", "candidateId", "positionId", "stage"),
      )
      .first();

    if (
      !phase ||
      isApplicationClosed(phase.application.stage) ||
      phase.status === "advanced" ||
      phase.status === "stopped"
    ) {
      throw new UserError("Candidatura non trovata o chiusa");
    }
    await assertOrganizer(tx, actor, phase.application.positionId);

    await assertNoActiveSession(tx, phase.id);
    await assertInterviewersExist(tx, payload.interviewerIds);
    await assertSessionSlot(
      tx,
      phase.application.id,
      new Date(payload.scheduledAt),
    );

    const created = await tx.orm.public.PhaseSession.select("id").create({
      applicationPhaseId: phase.id,
      scheduledAt: new Date(payload.scheduledAt),
      durationMinutes: payload.durationMinutes,
      meetingUrl: payload.meetingUrl || null,
      createdBy: actor.userId,
      interviewers: (rows) =>
        rows.create(payload.interviewerIds.map((userId) => ({ userId }))),
    });

    await refreshPhaseStatus(tx, phase.id);

    return {
      applicationId: phase.application.id,
      candidateId: phase.application.candidateId,
      positionId: phase.application.positionId,
      sessionId: created.id,
      applicationPhaseId: phase.id,
    };
  });
}

/**
 * Reschedules a scheduled session: date, duration, link and panel of the same
 * session; the sequence increments and the feedback drafts are kept.
 */
export async function rescheduleSession(
  actor: Actor,
  input: RescheduleSessionInput,
): Promise<
  ApplicationRef & { sessionId: string; applicationPhaseId: string }
> {
  const payload = rescheduleSessionSchema.parse(input);

  return db.transaction(async (tx) => {
    const session = await loadSession(tx, payload.sessionId);
    await assertOrganizer(tx, actor, session.positionId);
    assertSessionStatus(session, SESSION_TRANSITIONS.reschedule);
    await assertInterviewersExist(tx, payload.interviewerIds);
    await assertSessionSlot(
      tx,
      session.applicationId,
      new Date(payload.scheduledAt),
      session.id,
    );

    const removedWithFeedback = await countRows(
      tx.orm.public.SessionFeedback.where({ sessionId: session.id }).where(
        (s) => s.interviewerId.notIn(payload.interviewerIds),
      ),
    );
    if (removedWithFeedback > 0) {
      throw new UserError(
        "Un intervistatore che ha già scritto i riscontri non si può togliere",
      );
    }

    // The panel is a set of users: replace it whole
    await tx.orm.public.SessionInterviewer.where({
      sessionId: session.id,
    }).deleteAndCount();
    await tx.orm.public.SessionInterviewer.createAndCount(
      payload.interviewerIds.map((userId) => ({
        sessionId: session.id,
        userId,
      })),
    );

    await tx.orm.public.PhaseSession.where({ id: session.id }).updateFirst(
      (row, { fns }) => ({
        scheduledAt: new Date(payload.scheduledAt),
        durationMinutes: payload.durationMinutes,
        meetingUrl: payload.meetingUrl || null,
        sequence: fns.raw`${row.sequence} + 1`.returns("pg/int4@1"),
      }),
    );

    return {
      ...toRef(session),
      sessionId: session.id,
      applicationPhaseId: session.applicationPhaseId,
    };
  });
}

async function closeScheduledSession(
  actor: Actor,
  input: SessionIdInput,
  status: "cancelled" | "no_show",
  transition: "cancel" | "no_show",
): Promise<ApplicationRef & { sessionId: string; applicationPhaseId: string }> {
  const { sessionId } = sessionIdSchema.parse(input);

  return db.transaction(async (tx) => {
    const session = await loadSession(tx, sessionId);
    if (status === "cancelled") {
      await assertOrganizer(tx, actor, session.positionId);
    } else {
      await assertSessionMember(tx, actor, session);
    }
    assertSessionStatus(session, SESSION_TRANSITIONS[transition]);

    await tx.orm.public.PhaseSession.where({ id: session.id }).updateFirst({
      status,
    });
    await cancelSessionExercise(tx, session.id);
    await refreshPhaseStatus(tx, session.applicationPhaseId);

    return {
      ...toRef(session),
      sessionId: session.id,
      applicationPhaseId: session.applicationPhaseId,
    };
  });
}

/** scheduled -> cancelled (responsible or admin); the old session stays as history */
export async function cancelSession(
  actor: Actor,
  input: SessionIdInput,
): Promise<ApplicationRef & { sessionId: string; applicationPhaseId: string }> {
  return closeScheduledSession(actor, input, "cancelled", "cancel");
}

/** scheduled -> no_show (panel, responsible or admin); the old session stays as history */
export async function markSessionNoShow(
  actor: Actor,
  input: SessionIdInput,
): Promise<ApplicationRef & { sessionId: string; applicationPhaseId: string }> {
  return closeScheduledSession(actor, input, "no_show", "no_show");
}

/**
 * scheduled -> in_progress. In the same transaction every panel member gets
 * their feedback draft with the current items.
 */
export async function startSession(
  actor: Actor,
  input: SessionIdInput,
): Promise<ApplicationRef & { sessionId: string; applicationPhaseId: string }> {
  const { sessionId } = sessionIdSchema.parse(input);

  return db.transaction(async (tx) => {
    const session = await loadSession(tx, sessionId);
    await assertConductor(tx, actor, session);
    assertSessionStatus(session, SESSION_TRANSITIONS.start);

    await tx.orm.public.PhaseSession.where({ id: session.id }).updateFirst({
      status: "in_progress",
      startedAt: new Date(),
    });
    await createFeedbackDrafts(tx, session.id);

    return {
      ...toRef(session),
      sessionId: session.id,
      applicationPhaseId: session.applicationPhaseId,
    };
  });
}

/**
 * in_progress -> completed. An in-progress exercise attempt closes with the answers given;
 * a pending one is cancelled. The phase status is refreshed.
 */
export async function completeSession(
  actor: Actor,
  input: SessionIdInput,
): Promise<
  ApplicationRef & {
    sessionId: string;
    applicationPhaseId: string;
    exerciseAttemptId: string | null;
  }
> {
  const { sessionId } = sessionIdSchema.parse(input);

  return db.transaction(async (tx) => {
    const session = await loadSession(tx, sessionId);
    await assertConductor(tx, actor, session);
    assertSessionStatus(session, SESSION_TRANSITIONS.complete);

    await tx.orm.public.PhaseSession.where({ id: session.id }).updateFirst({
      status: "completed",
      endedAt: new Date(),
    });

    const exerciseAttempt = await tx.orm.public.ExerciseAttempt.where({
      phaseSessionId: session.id,
    })
      .select("id", "status")
      .first();

    if (exerciseAttempt?.status === "in_progress") {
      await tx.orm.public.ExerciseAttempt.where({
        id: exerciseAttempt.id,
      }).updateFirst({ status: "completed", completedAt: new Date() });
    } else if (exerciseAttempt?.status === "pending") {
      await tx.orm.public.ExerciseAttempt.where({
        id: exerciseAttempt.id,
      }).updateFirst({ status: "cancelled" });
    }

    await refreshPhaseStatus(tx, session.applicationPhaseId);

    return {
      ...toRef(session),
      sessionId: session.id,
      applicationPhaseId: session.applicationPhaseId,
      exerciseAttemptId: exerciseAttempt?.id ?? null,
    };
  });
}

/**
 * Replaces the personalized questions of the session; editable only while the
 * session is scheduled.
 */
export async function saveSessionQuestions(
  actor: Actor,
  input: SaveSessionQuestionsInput,
): Promise<
  ApplicationRef & { sessionId: string; applicationPhaseId: string }
> {
  return db.transaction(async (tx) => {
    const session = await loadSession(tx, input.sessionId);
    await assertSessionMember(tx, actor, session);
    assertSessionStatus(
      session,
      ["scheduled"],
      "Le domande personalizzate si modificano solo prima della sessione",
    );

    await tx.orm.public.SessionPreparationItem.where({
      sessionId: session.id,
    }).deleteAndCount();

    await tx.orm.public.SessionPreparationItem.createAndCount(
      input.questions.map((question, index) => ({
        sessionId: session.id,
        text: question.text,
        order: index,
        origin: question.origin,
        sourceRef: question.sourceRef ?? null,
      })),
    );

    return {
      ...toRef(session),
      sessionId: session.id,
      applicationPhaseId: session.applicationPhaseId,
    };
  });
}

export const LIVE_QUESTION_STATUS_MESSAGE =
  "Le domande si aggiungono durante la sessione";
export const EMPTY_QUESTION_MESSAGE = "Scrivi la domanda";

/**
 * A panel member adds a question while the session is in progress: it
 * becomes the session's last question, shared with the whole panel, and the
 * last item of every panel member's feedback. The questions prepared before
 * the start do not change.
 */
export async function addLiveSessionQuestion(
  actor: Actor,
  input: { sessionId: string; text: string },
): Promise<ApplicationRef & { sessionId: string; applicationPhaseId: string }> {
  const text = input.text.trim();
  return db.transaction(async (tx) => {
    const session = await loadSession(tx, input.sessionId);
    await assertConductor(tx, actor, session);
    await requireSessionInterviewer(tx, session.id, actor.userId);
    assertSessionStatus(session, ["in_progress"], LIVE_QUESTION_STATUS_MESSAGE);
    if (!text) throw new UserError(EMPTY_QUESTION_MESSAGE);

    const last = await tx.orm.public.SessionPreparationItem.where({
      sessionId: session.id,
    })
      .select("order")
      .orderBy((s) => s.order.desc())
      .first();
    const question = await tx.orm.public.SessionPreparationItem.select(
      "id",
    ).create({
      sessionId: session.id,
      text,
      order: (last?.order ?? -1) + 1,
      origin: "live",
    });

    const feedbacks = await tx.orm.public.SessionFeedback.where({
      sessionId: session.id,
    })
      .select("id")
      .include("items", (s) =>
        s
          .select("order")
          .orderBy((s) => s.order.desc())
          .limit(1),
      )
      .all();
    for (const feedback of feedbacks) {
      await tx.orm.public.SessionFeedbackItem.create({
        feedbackId: feedback.id,
        source: "session",
        sourceItemId: question.id,
        kind: "question",
        text,
        order: (feedback.items[0]?.order ?? -1) + 1,
      });
    }

    return {
      ...toRef(session),
      sessionId: session.id,
      applicationPhaseId: session.applicationPhaseId,
    };
  });
}
