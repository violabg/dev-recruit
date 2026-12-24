/**
 * Final decision of an application
 *
 * The responsible records assunto, ingaggiato or scartato with its reason and
 * economic terms. Domain logic only: no Next.js import and no cache call. It
 * never computes a score and never reads a weight.
 */

import { db } from "@/lib/db";
import type {
  ApplicationStage,
  RecordApplicationDecisionInput,
} from "@/lib/schemas";
import type { Actor } from "./actor";
import {
  APPLICATION_NOT_FOUND_MESSAGE,
  assertPositionOwner,
  isApplicationClosed,
  toApplicationRef,
  type ApplicationRef,
} from "./applications";
import { UserError } from "./user-error";

export async function recordFinalDecision(
  actor: Actor,
  input: RecordApplicationDecisionInput,
): Promise<ApplicationRef & { stage: ApplicationStage }> {
  return db.transaction(async (tx) => {
    const application = await tx.orm.public.Application.where({
      id: input.applicationId,
    })
      .select("id", "candidateId", "positionId", "stage", "decision")
      .include("position", (p) => p.select("engagementType"))
      .first();

    if (!application) {
      throw new UserError(APPLICATION_NOT_FOUND_MESSAGE);
    }

    const ref = toApplicationRef(application);

    await assertPositionOwner(tx, ref.positionId, actor.userId);

    if (application.decision !== null) {
      throw new UserError(
        "Decisione già registrata: correggila dall'area admin",
      );
    }

    // A closed application never reopens from the working area
    if (isApplicationClosed(application.stage)) {
      throw new UserError("La candidatura è già chiusa");
    }

    const lastPhase = await tx.orm.public.PositionPhase.where({
      positionId: application.positionId,
    })
      .select("id")
      .orderBy((p) => p.order.desc())
      .first();

    const lastApplicationPhase = lastPhase
      ? await tx.orm.public.ApplicationPhase.where({
          applicationId: application.id,
          positionPhaseId: lastPhase.id,
        })
          .select("status")
          .first()
      : null;

    if (lastApplicationPhase?.status !== "advanced") {
      throw new UserError("La candidatura non ha concluso tutte le fasi");
    }

    const engagementType = application.position.engagementType;

    if (input.outcome === "hired" && engagementType !== "internal") {
      throw new UserError("Esito non valido per il tipo di ingaggio");
    }

    if (input.outcome === "engaged" && engagementType !== "external") {
      throw new UserError("Esito non valido per il tipo di ingaggio");
    }

    let reasonId: string | null = null;

    if (input.outcome === "rejected") {
      if (!input.reasonId) {
        throw new UserError("Motivo non valido");
      }

      const reason = await tx.orm.public.Reason.where({ id: input.reasonId })
        .select("id", "isActive")
        .first();

      if (!reason || !reason.isActive) {
        throw new UserError("Motivo non valido");
      }

      reasonId = reason.id;
    }

    await tx.orm.public.Application.where({ id: application.id }).updateFirst({
      decision: input.outcome,
      decisionReasonId: reasonId,
      decisionNote: input.note ?? null,
      decisionSalary: input.outcome === "hired" ? (input.salary ?? null) : null,
      decisionContractType:
        input.outcome === "hired" ? (input.contractType ?? null) : null,
      decisionDailyRate:
        input.outcome === "engaged" ? (input.dailyRate ?? null) : null,
      decisionDurationMonths:
        input.outcome === "engaged" ? (input.durationMonths ?? null) : null,
      decidedBy: actor.userId,
      decidedAt: new Date(),
      stage: input.outcome,
      stageChangedAt: new Date(),
    });

    return { ...ref, stage: input.outcome };
  });
}
