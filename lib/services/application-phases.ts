/**
 * Application phases
 *
 * Progress of an application through the phases of its position's path:
 * entering a phase, the current phase, the status derived from the session,
 * advance/stop and the removal rule of a reached phase.
 * Domain logic only: no Next.js import and no cache call.
 */

import prisma from "@/lib/prisma";
import type { Prisma } from "@/lib/prisma/client";
import type {
  AdvanceApplicationPhaseInput,
  ApplicationPhaseStatus,
  ApplicationStage,
  StopApplicationInput,
} from "@/lib/schemas";
import { allFeedbackSubmitted } from "@/lib/utils/session-status";
import type { Actor } from "./actor";
import {
  assertPositionOwner,
  isApplicationClosed,
  setApplicationStage,
  type ApplicationRef,
  type DbClient,
} from "./applications";
import { cancelSessionExercise } from "./session-exercises";
import { UserError } from "./user-error";

const ACTIVE_SESSION_STATUSES = ["scheduled", "in_progress"] as const;

/** Creates the phase in pending, or returns the existing row of the pair */
export async function enterPhase(
  tx: Prisma.TransactionClient,
  applicationId: string,
  positionPhaseId: string,
): Promise<{ applicationPhaseId: string }> {
  const existing = await tx.applicationPhase.findUnique({
    where: {
      applicationId_positionPhaseId: { applicationId, positionPhaseId },
    },
    select: { id: true },
  });

  if (existing) return { applicationPhaseId: existing.id };

  const created = await tx.applicationPhase.create({
    data: { applicationId, positionPhaseId, status: "pending" },
    select: { id: true },
  });

  return { applicationPhaseId: created.id };
}

/**
 * The phase the application is in: the highest phase of the path whose status
 * is not advanced; when every reached phase is advanced, the last advanced
 * one (the application waits for the final decision).
 */
export async function currentApplicationPhase(
  client: DbClient,
  applicationId: string,
): Promise<{
  id: string;
  positionPhaseId: string;
  status: ApplicationPhaseStatus;
  order: number;
} | null> {
  const phases = await client.applicationPhase.findMany({
    where: { applicationId },
    orderBy: { positionPhase: { order: "desc" } },
    select: {
      id: true,
      positionPhaseId: true,
      status: true,
      positionPhase: { select: { order: true } },
    },
  });

  if (phases.length === 0) return null;

  const pending = phases.find((phase) => phase.status !== "advanced");
  const current = pending ?? phases[0];

  return {
    id: current.id,
    positionPhaseId: current.positionPhaseId,
    status: current.status,
    order: current.positionPhase.order,
  };
}

/**
 * Status of the phase derived from its sessions: a scheduled or in-progress
 * session keeps it planned; a completed session with every panel feedback
 * submitted makes it await the decision; anything else is pending.
 */
export async function refreshPhaseStatus(
  tx: Prisma.TransactionClient,
  applicationPhaseId: string,
): Promise<ApplicationPhaseStatus> {
  const phase = await tx.applicationPhase.findUnique({
    where: { id: applicationPhaseId },
    select: {
      id: true,
      status: true,
      sessions: {
        orderBy: { scheduledAt: "desc" },
        select: {
          status: true,
          interviewers: { select: { userId: true } },
          feedbacks: { select: { interviewerId: true, status: true } },
        },
      },
    },
  });

  if (!phase) {
    throw new UserError("Fase non trovata");
  }

  if (phase.status === "advanced" || phase.status === "stopped") {
    return phase.status;
  }

  const active = phase.sessions.find((session) =>
    ACTIVE_SESSION_STATUSES.includes(
      session.status as (typeof ACTIVE_SESSION_STATUSES)[number],
    ),
  );
  const latestCompleted = phase.sessions.find(
    (session) => session.status === "completed",
  );

  let status: ApplicationPhaseStatus;
  if (active) {
    status = "session_planned";
  } else if (latestCompleted) {
    status = allFeedbackSubmitted(
      latestCompleted.interviewers.map((interviewer) => interviewer.userId),
      latestCompleted.feedbacks,
    )
      ? "awaiting_decision"
      : "session_planned";
  } else {
    status = "pending";
  }

  await tx.applicationPhase.update({
    where: { id: applicationPhaseId },
    data: { status },
  });

  return status;
}

/**
 * Avanti: only when every feedback of the session is submitted; enters the
 * next phase of the path, or waits for the final decision after the last one.
 */
export async function advanceApplicationPhase(
  actor: Actor,
  input: AdvanceApplicationPhaseInput,
): Promise<
  ApplicationRef & {
    applicationPhaseId: string;
    nextApplicationPhaseId: string | null;
    stage: ApplicationStage;
  }
> {
  return prisma.$transaction(async (tx) => {
    const phase = await tx.applicationPhase.findUnique({
      where: { id: input.applicationPhaseId },
      select: {
        id: true,
        status: true,
        positionPhase: { select: { positionId: true, order: true } },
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

    if (!phase) {
      throw new UserError("Fase non trovata");
    }

    const ref: ApplicationRef = {
      applicationId: phase.application.id,
      candidateId: phase.application.candidateId,
      positionId: phase.application.positionId,
    };

    await assertPositionOwner(tx, ref.positionId, actor.userId);

    if (isApplicationClosed(phase.application.stage)) {
      throw new UserError("La candidatura è già chiusa");
    }

    if (phase.status !== "awaiting_decision") {
      throw new UserError("La fase non ha ancora tutti i riscontri");
    }

    await tx.applicationPhase.update({
      where: { id: phase.id },
      data: {
        outcome: "advance",
        status: "advanced",
        decidedBy: actor.userId,
        decidedAt: new Date(),
      },
    });

    const nextPhase = await tx.positionPhase.findFirst({
      where: {
        positionId: phase.positionPhase.positionId,
        order: { gt: phase.positionPhase.order },
      },
      orderBy: { order: "asc" },
      select: { id: true },
    });

    let nextApplicationPhaseId: string | null = null;
    if (nextPhase) {
      const next = await enterPhase(tx, ref.applicationId, nextPhase.id);
      nextApplicationPhaseId = next.applicationPhaseId;
    }

    return {
      ...ref,
      applicationPhaseId: phase.id,
      nextApplicationPhaseId,
      stage: phase.application.stage,
    };
  });
}

/**
 * Stop: allowed at any moment of the phase until the last one is advanced, closes the application as
 * rejected with a reason and an optional note, cancels the active session and
 * its open exercise attempt.
 */
export async function stopApplication(
  actor: Actor,
  input: StopApplicationInput,
): Promise<ApplicationRef & { applicationPhaseId: string | null }> {
  return prisma.$transaction(async (tx) => {
    const application = await tx.application.findUnique({
      where: { id: input.applicationId },
      select: {
        id: true,
        candidateId: true,
        positionId: true,
        stage: true,
      },
    });

    if (!application) {
      throw new UserError("Candidatura non trovata");
    }

    const ref: ApplicationRef = {
      applicationId: application.id,
      candidateId: application.candidateId,
      positionId: application.positionId,
    };

    await assertPositionOwner(tx, ref.positionId, actor.userId);

    if (isApplicationClosed(application.stage)) {
      throw new UserError("La candidatura è già chiusa");
    }

    if (application.stage === "triage") {
      throw new UserError("In triage usa Scarta");
    }

    const reason = await tx.reason.findUnique({
      where: { id: input.reasonId },
      select: { id: true, isActive: true },
    });

    if (!reason || !reason.isActive) {
      throw new UserError("Motivo non valido");
    }

    const current = await currentApplicationPhase(tx, application.id);

    // The last phase is already advanced: the application waits for the final
    // decision, which is where a discard goes.
    if (current?.status === "advanced") {
      throw new UserError(
        "Dopo l'ultima fase la candidatura si scarta con la decisione finale",
      );
    }

    if (current) {
      await tx.applicationPhase.update({
        where: { id: current.id },
        data: {
          outcome: "stop",
          status: "stopped",
          reasonId: reason.id,
          note: input.note ?? null,
          decidedBy: actor.userId,
          decidedAt: new Date(),
        },
      });

      const activeSession = await tx.phaseSession.findFirst({
        where: {
          applicationPhaseId: current.id,
          status: { in: [...ACTIVE_SESSION_STATUSES] },
        },
        select: { id: true },
      });

      if (activeSession) {
        await tx.phaseSession.update({
          where: { id: activeSession.id },
          data: { status: "cancelled" },
        });
        await cancelSessionExercise(tx, activeSession.id);
      }
    }

    await setApplicationStage(tx, application.id, "rejected");

    return { ...ref, applicationPhaseId: current?.id ?? null };
  });
}

/** A phase already reached by an application cannot leave the position path. */
export async function assertPhaseNotReached(
  client: DbClient,
  positionPhaseId: string,
): Promise<void> {
  const reached = await client.applicationPhase.count({
    where: { positionPhaseId },
  });

  if (reached > 0) {
    throw new UserError(
      "La fase è già stata raggiunta da una candidatura e non si può togliere",
    );
  }
}


