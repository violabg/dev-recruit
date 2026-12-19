"use server";

import { requireAdmin } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { baseSchemas } from "@/lib/schemas/base";
import { toActor } from "@/lib/services/actor";
import {
  adminBackToPhase,
  adminReopenEvaluation,
  adminReopenFeedback,
  adminUndoFinalDecision,
  adminUndoPhaseStop,
} from "@/lib/services/admin-corrections";
import { undoCorrection, type Correction } from "@/lib/services/history";
import type { ActionResult } from "@/lib/utils/action-result";
import {
  invalidateApplicationProgress,
  invalidateCandidateCache,
  invalidateEvaluationCache,
  invalidateExerciseAttemptCache,
  invalidateExerciseCache,
  invalidateFeedbackChange,
  invalidatePositionCache,
  invalidateQuestionCache,
  invalidateSessionChange,
} from "@/lib/utils/cache-utils";
import { runAction } from "../run-action";

// Guided corrections and the undo of a correction: administrators only, each
// with the reason the history records.

async function correctionBy(reason: string): Promise<Correction> {
  return { actor: toActor(await requireAdmin()), reason: String(reason ?? "") };
}

export async function adminUndoPhaseStopAction(
  applicationPhaseId: string,
  reason: string,
): Promise<ActionResult> {
  return runAction("adminUndoPhaseStopAction", async () => {
    const by = await correctionBy(reason);
    const id = baseSchemas.id.parse(applicationPhaseId);
    const refs = await prisma.$transaction((tx) => adminUndoPhaseStop(tx, by, id));
    invalidateApplicationProgress({ ...refs, applicationPhaseId: id });
  });
}

export async function adminUndoFinalDecisionAction(
  applicationId: string,
  reason: string,
): Promise<ActionResult> {
  return runAction("adminUndoFinalDecisionAction", async () => {
    const by = await correctionBy(reason);
    const id = baseSchemas.id.parse(applicationId);
    const refs = await prisma.$transaction((tx) => adminUndoFinalDecision(tx, by, id));
    invalidateApplicationProgress(refs);
  });
}

export async function adminReopenFeedbackAction(
  feedbackId: string,
  reason: string,
): Promise<ActionResult> {
  return runAction("adminReopenFeedbackAction", async () => {
    const by = await correctionBy(reason);
    const id = baseSchemas.id.parse(feedbackId);
    const refs = await prisma.$transaction((tx) => adminReopenFeedback(tx, by, id));
    invalidateFeedbackChange(refs);
  });
}

export async function adminReopenEvaluationAction(
  evaluationId: string,
  reason: string,
): Promise<ActionResult> {
  return runAction("adminReopenEvaluationAction", async () => {
    const by = await correctionBy(reason);
    const id = baseSchemas.id.parse(evaluationId);
    const refs = await prisma.$transaction((tx) => adminReopenEvaluation(tx, by, id));
    invalidateEvaluationCache({ evaluationId: id });
    invalidateExerciseAttemptCache();
    invalidateFeedbackChange(refs);
  });
}

export async function adminBackToPhaseAction(
  applicationPhaseId: string,
  reason: string,
): Promise<ActionResult> {
  return runAction("adminBackToPhaseAction", async () => {
    const by = await correctionBy(reason);
    const id = baseSchemas.id.parse(applicationPhaseId);
    const refs = await prisma.$transaction((tx) => adminBackToPhase(tx, by, id));
    invalidateSessionChange({ ...refs, applicationPhaseId: id }, { deleted: true });
  });
}

/** Undoes a correction from the history, then expires what it may have touched */
export async function undoCorrectionAction(
  correctionId: string,
  reason: string,
): Promise<ActionResult> {
  return runAction("undoCorrectionAction", async () => {
    const by = await correctionBy(reason);
    const id = baseSchemas.id.parse(correctionId);
    const target = await prisma.$transaction((tx) => undoCorrection(tx, by, id));

    if (target.applicationId) {
      const application = await prisma.application.findUnique({
        where: { id: target.applicationId },
        select: { candidateId: true },
      });
      // The undo may remove or bring back the sessions of the application
      if (application) invalidateSessionChange(application, { deleted: true });
      else invalidateCandidateCache({ deleted: true });
      return;
    }
    switch (target.entity) {
      case "candidate":
        invalidateCandidateCache({ candidateId: target.entityId });
        break;
      case "exercise":
        invalidateExerciseCache({
          exerciseId: target.entityId,
          positionId: target.positionId ?? undefined,
        });
        break;
      case "question":
        invalidateQuestionCache({ questionId: target.entityId });
        break;
      default:
        if (target.positionId) invalidatePositionCache(target.positionId);
    }
  });
}
