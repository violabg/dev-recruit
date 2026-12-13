/**
 * Final decision of an application
 *
 * The responsible records assunto, ingaggiato or scartato with its reason and
 * economic terms. Domain logic only: no Next.js import and no cache call. It
 * never computes a score and never reads a weight.
 */

import prisma from "@/lib/prisma";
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
  return prisma.$transaction(async (tx) => {
    const application = await tx.application.findUnique({
      where: { id: input.applicationId },
      select: {
        id: true,
        candidateId: true,
        positionId: true,
        stage: true,
        decision: true,
        position: { select: { engagementType: true } },
      },
    });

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

    const lastPhase = await tx.positionPhase.findFirst({
      where: { positionId: application.positionId },
      orderBy: { order: "desc" },
      select: { id: true },
    });

    const lastApplicationPhase = lastPhase
      ? await tx.applicationPhase.findUnique({
          where: {
            applicationId_positionPhaseId: {
              applicationId: application.id,
              positionPhaseId: lastPhase.id,
            },
          },
          select: { status: true },
        })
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

      const reason = await tx.reason.findUnique({
        where: { id: input.reasonId },
        select: { id: true, isActive: true },
      });

      if (!reason || !reason.isActive) {
        throw new UserError("Motivo non valido");
      }

      reasonId = reason.id;
    }

    await tx.application.update({
      where: { id: application.id },
      data: {
        decision: input.outcome,
        decisionReasonId: reasonId,
        decisionNote: input.note ?? null,
        decisionSalary:
          input.outcome === "hired" ? (input.salary ?? null) : null,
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
      },
    });

    return { ...ref, stage: input.outcome };
  });
}
