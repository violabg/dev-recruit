/**
 * Application phases
 *
 * Progress of an application through the phases of its position's path:
 * entering a phase, the status derived from the session, advance/stop and the
 * removal rule of a reached phase.
 * Domain logic only: no Next.js import and no cache call.
 */

import { db, type DbTransaction } from "@/lib/db";
import { countRows } from "@/lib/db-query";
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
  loadOwnedApplication,
  toApplicationRef,
  type ApplicationRef,
  type DbClient,
} from "./applications";
import { cancelSessionExercise } from "./session-exercises";
import { findOrThrow } from "./find-or-throw";
import { UserError } from "./user-error";
import { ACTIVE_SESSION_STATUSES } from "@/lib/schemas/session";

/** Creates the phase in pending, or returns the existing row of the pair */
export async function enterPhase(
  tx: DbTransaction,
  applicationId: string,
  positionPhaseId: string,
): Promise<{ applicationPhaseId: string }> {
  const existing = await tx.orm.public.ApplicationPhase.where({
    applicationId,
    positionPhaseId,
  })
    .select("id")
    .first();

  if (existing) return { applicationPhaseId: existing.id };

  const created = await tx.orm.public.ApplicationPhase.select("id").create({
    applicationId,
    positionPhaseId,
  });

  return { applicationPhaseId: created.id };
}

/**
 * Status of the phase derived from its sessions: a scheduled or in-progress
 * session keeps it planned; feedback missing on any completed session keeps
 * it planned too; completed sessions with every panel feedback submitted make
 * it await the decision; without a completed session it is pending.
 */
export async function refreshPhaseStatus(
  tx: DbTransaction,
  applicationPhaseId: string,
): Promise<ApplicationPhaseStatus> {
  const phase = await findOrThrow(
    tx.orm.public.ApplicationPhase.where({ id: applicationPhaseId })
      .select("status")
      .include("sessions", (s) =>
        s
          .select("status")
          .include("interviewers", (s) => s.select("userId"))
          .include("feedbacks", (s) => s.select("interviewerId", "status")),
      )
      .first(),
    "Fase non trovata",
  );

  if (phase.status === "advanced" || phase.status === "stopped") {
    return phase.status;
  }

  const active = phase.sessions.find((session) =>
    ACTIVE_SESSION_STATUSES.includes(
      session.status as (typeof ACTIVE_SESSION_STATUSES)[number],
    ),
  );
  const completed = phase.sessions.filter(
    (session) => session.status === "completed",
  );

  let status: ApplicationPhaseStatus;
  if (active) {
    status = "session_planned";
  } else if (completed.length > 0) {
    status = completed.every((session) =>
      allFeedbackSubmitted(
        session.interviewers.map((interviewer) => interviewer.userId),
        session.feedbacks,
      ),
    )
      ? "awaiting_decision"
      : "session_planned";
  } else {
    status = "pending";
  }

  await tx.orm.public.ApplicationPhase.where({
    id: applicationPhaseId,
  }).updateFirst({ status });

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
  return db.transaction(async (tx) => {
    const phase = await findOrThrow(
      tx.orm.public.ApplicationPhase.where({ id: input.applicationPhaseId })
        .select("id", "status")
        .include("positionPhase", (p) => p.select("positionId", "order"))
        .include("application", (a) =>
          a.select("id", "candidateId", "positionId", "stage"),
        )
        .first(),
      "Fase non trovata",
    );

    const ref = toApplicationRef(phase.application);

    await assertPositionOwner(tx, ref.positionId, actor.userId);

    if (isApplicationClosed(phase.application.stage)) {
      throw new UserError("La candidatura è già chiusa");
    }

    if (phase.status !== "awaiting_decision") {
      throw new UserError("La fase non ha ancora tutti i riscontri");
    }

    await tx.orm.public.ApplicationPhase.where({ id: phase.id }).updateFirst({
      outcome: "advance",
      status: "advanced",
      decidedBy: actor.userId,
      decidedAt: new Date(),
    });

    const nextPhase = await tx.orm.public.PositionPhase.where({
      positionId: phase.positionPhase.positionId,
    })
      .where((p) => p.order.gt(phase.positionPhase.order))
      .select("id")
      .orderBy((p) => p.order.asc())
      .first();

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
  return db.transaction(async (tx) => {
    const application = await loadOwnedApplication(
      tx,
      input.applicationId,
      actor,
    );
    const ref = toApplicationRef(application);

    if (isApplicationClosed(application.stage)) {
      throw new UserError("La candidatura è già chiusa");
    }

    if (application.stage === "triage") {
      throw new UserError("In triage usa Scarta");
    }

    const reason = await tx.orm.public.Reason.where({ id: input.reasonId })
      .select("id", "isActive")
      .first();

    if (!reason || !reason.isActive) {
      throw new UserError("Motivo non valido");
    }

    // The current phase: the last reached phase not advanced
    const reached = await tx.orm.public.ApplicationPhase.where({
      applicationId: application.id,
    })
      .select("id", "status")
      .orderBy((p) => p.positionPhase.order.desc())
      .all();
    const current = reached.find((phase) => phase.status !== "advanced");

    // Every reached phase is advanced: the application waits for the final
    // decision, which is where a discard goes.
    if (!current && reached.length > 0) {
      throw new UserError(
        "Dopo l'ultima fase la candidatura si scarta con la decisione finale",
      );
    }

    if (current) {
      await tx.orm.public.ApplicationPhase.where({
        id: current.id,
      }).updateFirst({
        outcome: "stop",
        status: "stopped",
        reasonId: reason.id,
        note: input.note ?? null,
        decidedBy: actor.userId,
        decidedAt: new Date(),
      });

      const activeSession = await tx.orm.public.PhaseSession.where({
        applicationPhaseId: current.id,
      })
        .where((s) => s.status.in([...ACTIVE_SESSION_STATUSES]))
        .select("id")
        .first();

      if (activeSession) {
        await tx.orm.public.PhaseSession.where({
          id: activeSession.id,
        }).updateFirst({ status: "cancelled" });
        await cancelSessionExercise(tx, activeSession.id);
      }
    }

    await tx.orm.public.Application.where({ id: application.id }).updateFirst({
      stage: "rejected",
      stageChangedAt: new Date(),
    });

    return { ...ref, applicationPhaseId: current?.id ?? null };
  });
}

/** A phase already reached by an application cannot leave the position path. */
export async function assertPhaseNotReached(
  client: DbClient,
  positionPhaseId: string,
): Promise<void> {
  const reached = await countRows(
    client.orm.public.ApplicationPhase.where({ positionPhaseId }),
  );

  if (reached > 0) {
    throw new UserError(
      "La fase è già stata raggiunta da una candidatura e non si può togliere",
    );
  }
}


