/**
 * Sessions of an application phase
 *
 * Lifecycle of a PhaseSession: scheduling, rescheduling, start, end, cancel,
 * no-show and the personalized questions of the session.
 * Domain logic only: no Next.js import and no cache call. It throws UserError
 * for expected failures; the callers invalidate the cache.
 */

import prisma from "@/lib/prisma";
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
import { ACTIVE_SESSION_STATUSES } from "@/lib/schemas/session";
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
  scheduledAt: Date;
};

/** Loads the session with its application ids or throws UserError. */
export async function loadSession(
  client: DbClient,
  sessionId: string,
): Promise<SessionWithContext> {
  const session = await findOrThrow(
    client.phaseSession.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        status: true,
        applicationPhaseId: true,
        scheduledAt: true,
        interviewers: { select: { userId: true } },
        applicationPhase: {
          select: {
            applicationId: true,
            positionPhaseId: true,
            application: {
              select: { candidateId: true, positionId: true },
            },
          },
        },
      },
    }),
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
    scheduledAt: session.scheduledAt,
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
  const interviewer = await findOrThrow(
    client.sessionInterviewer.findUnique({
      where: { sessionId_userId: { sessionId, userId } },
      select: { id: true },
    }),
    "Non partecipi a questa sessione",
  );
}

/** Throws UserError when a user id is missing, banned or not eligible. */
export async function assertInterviewersExist(
  client: DbClient,
  userIds: string[],
): Promise<void> {
  const ids = [...new Set(userIds)];
  const found = await client.user.count({
    where: { id: { in: ids }, banned: false },
  });

  if (found !== ids.length) {
    throw new UserError(
      "Uno o più intervistatori non sono utenti dell'app",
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

  return prisma.$transaction(async (tx) => {
    const phase = await tx.applicationPhase.findUnique({
      where: { id: payload.applicationPhaseId },
      select: {
        id: true,
        status: true,
        application: {
          select: {
            id: true,
            candidateId: true,
            positionId: true,
            stage: true,
          },
        },
      },
    });

    if (
      !phase ||
      isApplicationClosed(phase.application.stage) ||
      phase.status === "advanced" ||
      phase.status === "stopped"
    ) {
      throw new UserError("Candidatura non trovata o chiusa");
    }
    await assertOrganizer(tx, actor, phase.application.positionId);

    const active = await tx.phaseSession.findFirst({
      where: {
        applicationPhaseId: phase.id,
        status: { in: [...ACTIVE_SESSION_STATUSES] },
      },
      select: { id: true },
    });

    if (active) {
      throw new UserError("La fase ha già una sessione attiva");
    }

    await assertInterviewersExist(tx, payload.interviewerIds);

    const created = await tx.phaseSession.create({
      data: {
        applicationPhaseId: phase.id,
        scheduledAt: new Date(payload.scheduledAt),
        durationMinutes: payload.durationMinutes,
        meetingUrl: payload.meetingUrl || null,
        createdBy: actor.userId,
        interviewers: {
          create: payload.interviewerIds.map((userId) => ({ userId })),
        },
      },
      select: { id: true },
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

  return prisma.$transaction(async (tx) => {
    const session = await loadSession(tx, payload.sessionId);
    await assertOrganizer(tx, actor, session.positionId);
    assertSessionStatus(session, SESSION_TRANSITIONS.reschedule);
    await assertInterviewersExist(tx, payload.interviewerIds);

    const existing = await tx.sessionInterviewer.findMany({
      where: { sessionId: session.id },
      select: { id: true, userId: true },
    });
    const wanted = new Set(payload.interviewerIds);

    for (const interviewer of existing) {
      if (wanted.has(interviewer.userId)) continue;

      const feedback = await tx.sessionFeedback.count({
        where: { sessionId: session.id, interviewerId: interviewer.userId },
      });
      if (feedback > 0) {
        throw new UserError(
          "Un intervistatore che ha già scritto i riscontri non si può togliere",
        );
      }

      await tx.sessionInterviewer.delete({ where: { id: interviewer.id } });
    }

    const existingUserIds = new Set(
      existing.map((interviewer) => interviewer.userId),
    );
    for (const userId of payload.interviewerIds) {
      if (existingUserIds.has(userId)) continue;
      await tx.sessionInterviewer.create({
        data: { sessionId: session.id, userId },
      });
    }

    await tx.phaseSession.update({
      where: { id: session.id },
      data: {
        scheduledAt: new Date(payload.scheduledAt),
        durationMinutes: payload.durationMinutes,
        meetingUrl: payload.meetingUrl || null,
        sequence: { increment: 1 },
      },
    });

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
): Promise<ApplicationRef & { sessionId: string; applicationPhaseId: string }> {
  const { sessionId } = sessionIdSchema.parse(input);

  return prisma.$transaction(async (tx) => {
    const session = await loadSession(tx, sessionId);
    if (status === "cancelled") {
      await assertOrganizer(tx, actor, session.positionId);
    } else {
      await assertSessionMember(tx, actor, session);
    }
    assertSessionStatus(
      session,
      status === "cancelled"
        ? SESSION_TRANSITIONS.cancel
        : SESSION_TRANSITIONS.no_show,
    );

    await tx.phaseSession.update({
      where: { id: session.id },
      data: { status },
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
  return closeScheduledSession(actor, input, "cancelled");
}

/** scheduled -> no_show (panel, responsible or admin); the old session stays as history */
export async function markSessionNoShow(
  actor: Actor,
  input: SessionIdInput,
): Promise<ApplicationRef & { sessionId: string; applicationPhaseId: string }> {
  return closeScheduledSession(actor, input, "no_show");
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

  return prisma.$transaction(async (tx) => {
    const session = await loadSession(tx, sessionId);
    await assertConductor(tx, actor, session);
    assertSessionStatus(session, SESSION_TRANSITIONS.start);

    await tx.phaseSession.update({
      where: { id: session.id },
      data: { status: "in_progress", startedAt: new Date() },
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

  return prisma.$transaction(async (tx) => {
    const session = await loadSession(tx, sessionId);
    await assertConductor(tx, actor, session);
    assertSessionStatus(session, SESSION_TRANSITIONS.complete);

    await tx.phaseSession.update({
      where: { id: session.id },
      data: { status: "completed", endedAt: new Date() },
    });

    const exerciseAttempt = await tx.exerciseAttempt.findUnique({
      where: { phaseSessionId: session.id },
      select: { id: true, status: true },
    });

    if (exerciseAttempt?.status === "in_progress") {
      await tx.exerciseAttempt.update({
        where: { id: exerciseAttempt.id },
        data: { status: "completed", completedAt: new Date() },
      });
    } else if (exerciseAttempt?.status === "pending") {
      await tx.exerciseAttempt.update({
        where: { id: exerciseAttempt.id },
        data: { status: "cancelled" },
      });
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
  return prisma.$transaction(async (tx) => {
    const session = await loadSession(tx, input.sessionId);
    await assertSessionMember(tx, actor, session);
    assertSessionStatus(
      session,
      ["scheduled"],
      "Le domande personalizzate si modificano solo prima della sessione",
    );

    await tx.sessionPreparationItem.deleteMany({
      where: { sessionId: session.id },
    });

    if (input.questions.length > 0) {
      await tx.sessionPreparationItem.createMany({
        data: input.questions.map((question, index) => ({
          sessionId: session.id,
          text: question.text,
          order: index,
          origin: question.origin,
          sourceRef: question.sourceRef ?? null,
        })),
      });
    }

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
  return prisma.$transaction(async (tx) => {
    const session = await loadSession(tx, input.sessionId);
    await assertConductor(tx, actor, session);
    await requireSessionInterviewer(tx, session.id, actor.userId);
    assertSessionStatus(session, ["in_progress"], LIVE_QUESTION_STATUS_MESSAGE);
    if (!text) throw new UserError(EMPTY_QUESTION_MESSAGE);

    const last = await tx.sessionPreparationItem.findFirst({
      where: { sessionId: session.id },
      orderBy: { order: "desc" },
      select: { order: true },
    });
    const question = await tx.sessionPreparationItem.create({
      data: {
        sessionId: session.id,
        text,
        order: (last?.order ?? -1) + 1,
        origin: "live",
      },
      select: { id: true },
    });

    const feedbacks = await tx.sessionFeedback.findMany({
      where: { sessionId: session.id },
      select: {
        id: true,
        items: { orderBy: { order: "desc" }, take: 1, select: { order: true } },
      },
    });
    for (const feedback of feedbacks) {
      await tx.sessionFeedbackItem.create({
        data: {
          feedbackId: feedback.id,
          source: "session",
          sourceItemId: question.id,
          kind: "question",
          text,
          order: (feedback.items[0]?.order ?? -1) + 1,
        },
      });
    }

    return {
      ...toRef(session),
      sessionId: session.id,
      applicationPhaseId: session.applicationPhaseId,
    };
  });
}
