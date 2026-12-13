"use server";

import { routes } from "@/lib/routes";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth-server";
import { toActor } from "@/lib/services/actor";
import type { Correction } from "@/lib/services/history";
import prisma from "@/lib/prisma";
import { baseSchemas } from "@/lib/schemas/base";
import {
  adminApplicationFormSchema,
  adminApplicationPhaseFormSchema,
  adminCandidateFormSchema,
  adminDecisionFormSchema,
  adminFeedbackFormSchema,
  adminPositionFormSchema,
  adminExerciseFormSchema,
  adminSessionFormSchema,
  type AdminApplicationFormData,
  type AdminApplicationPhaseFormData,
  type AdminCandidateFormData,
  type AdminDecisionFormData,
  type AdminFeedbackFormData,
  type AdminPositionFormData,
  type AdminExerciseFormData,
  type AdminSessionFormData,
} from "@/lib/schemas/admin";
import {
  positionPhaseFormSchema,
  type PositionPhaseFormData,
} from "@/lib/schemas/position-phase";
import {
  adminDeleteApplication,
  adminDeleteApplicationPhase,
  adminDeleteCandidate,
  adminDeleteFeedback,
  adminDeletePosition,
  adminDeletePositionPhase,
  adminDeleteQuestion,
  adminDeleteExercise,
  adminDeleteSession,
  adminUpdateApplication,
  adminUpdateApplicationPhase,
  adminUpdateCandidate,
  adminUpdateDecision,
  adminUpdateFeedback,
  adminUpdatePosition,
  adminUpdatePositionPhase,
  adminUpdateExercise,
  adminUpdateSession,
} from "@/lib/services/admin-corrections";
import { deleteUnreferencedCodebaseArchives } from "@/lib/services/codebase-archive";
import { storageLogger } from "@/lib/services/logger";
import { deleteResumeFromR2 } from "@/lib/services/r2-storage";
import type { ActionResult } from "@/lib/utils/action-result";
import {
  invalidateCandidateCache,
  invalidatePositionCache,
  invalidatePositionPhaseCache,
  invalidateQuestionCache,
  invalidateExerciseCache,
  invalidateSessionChange,
  invalidateFeedbackChange,
  invalidateApplicationProgress,
} from "@/lib/utils/cache-utils";
import { runAction } from "../run-action";

// Admin corrections: administrators only (requireAdmin right after the session
// check, before parsing input), each with the reason the history records. They
// write any field of any entity in any state and delete any entity except
// users, then invalidate the same caches as the flow action they override.

function correctionBy(user: { id: string; role?: string | null }, reason: string): Correction {
  return { actor: toActor(user), reason: String(reason ?? "") };
}

// ====================
// POSITIONS
// ====================

export async function adminUpdatePositionAction(
  positionId: string,
  values: AdminPositionFormData,
  reason: string,
): Promise<ActionResult> {
  return runAction("adminUpdatePositionAction", async () => {
    const by = correctionBy(await requireAdmin(), reason);
    const id = baseSchemas.id.parse(positionId);
    const payload = adminPositionFormSchema.parse(values);

    await prisma.$transaction((tx) =>
      adminUpdatePosition(tx, by, id, payload),
    );
    invalidatePositionCache(id);
  });
}

export async function adminDeletePositionAction(
  positionId: string,
  reason: string,
): Promise<ActionResult | void> {
  return runAction("adminDeletePositionAction", async () => {
    const by = correctionBy(await requireAdmin(), reason);
    const id = baseSchemas.id.parse(positionId);

    await prisma.$transaction((tx) => adminDeletePosition(tx, by, id));
    invalidatePositionCache(id, { deleted: true });

    redirect(routes.admin.positions());
  });
}

export async function adminUpdatePositionPhaseAction(
  phaseId: string,
  values: PositionPhaseFormData,
  reason: string,
): Promise<ActionResult> {
  return runAction("adminUpdatePositionPhaseAction", async () => {
    const by = correctionBy(await requireAdmin(), reason);
    const id = baseSchemas.id.parse(phaseId);
    const payload = positionPhaseFormSchema.parse(values);

    const { positionId } = await prisma.$transaction((tx) =>
      adminUpdatePositionPhase(tx, by, id, payload),
    );
    invalidatePositionPhaseCache(positionId, id);
  });
}

export async function adminDeletePositionPhaseAction(
  phaseId: string,
  reason: string,
): Promise<ActionResult | void> {
  return runAction("adminDeletePositionPhaseAction", async () => {
    const by = correctionBy(await requireAdmin(), reason);
    const id = baseSchemas.id.parse(phaseId);

    const { positionId } = await prisma.$transaction((tx) =>
      adminDeletePositionPhase(tx, by, id),
    );
    invalidatePositionPhaseCache(positionId, id, { deleted: true });

    redirect(routes.admin.positions());
  });
}

// ====================
// CANDIDATES
// ====================

export async function adminUpdateCandidateAction(
  id: string,
  values: AdminCandidateFormData,
  reason: string,
): Promise<ActionResult> {
  return runAction("adminUpdateCandidateAction", async () => {
    const by = correctionBy(await requireAdmin(), reason);
    const candidateId = baseSchemas.id.parse(id);
    const payload = adminCandidateFormSchema.parse(values);

    const { positionIds } = await prisma.$transaction((tx) =>
      adminUpdateCandidate(tx, by, candidateId, payload),
    );

    invalidateCandidateCache({ candidateId, positionIds });
  });
}

export async function adminDeleteCandidateAction(
  id: string,
  reason: string,
): Promise<ActionResult | void> {
  return runAction("adminDeleteCandidateAction", async () => {
    const by = correctionBy(await requireAdmin(), reason);
    const candidateId = baseSchemas.id.parse(id);

    const { positionIds, resumeUrl } = await prisma.$transaction((tx) =>
      adminDeleteCandidate(tx, by, candidateId),
    );

    // The stored resume goes too; a storage failure never blocks the delete
    if (resumeUrl) {
      try {
        await deleteResumeFromR2(resumeUrl);
      } catch (error) {
        storageLogger.error(
          "Failed to delete resume during admin candidate deletion",
          { error, candidateId },
        );
      }
    }

    invalidateCandidateCache({ candidateId, positionIds, deleted: true });

    redirect(routes.admin.candidates());
  });
}

// ====================
// APPLICATIONS AND DECISIONS
// ====================

export async function adminUpdateApplicationAction(
  id: string,
  values: AdminApplicationFormData,
  reason: string,
): Promise<ActionResult> {
  return runAction("adminUpdateApplicationAction", async () => {
    const by = correctionBy(await requireAdmin(), reason);
    const applicationId = baseSchemas.id.parse(id);
    const payload = adminApplicationFormSchema.parse(values);

    const { candidateId, positionId } = await prisma.$transaction((tx) =>
      adminUpdateApplication(tx, by, applicationId, payload),
    );

    invalidateApplicationProgress({ applicationId, candidateId, positionId });
  });
}

export async function adminDeleteApplicationAction(
  id: string,
  reason: string,
): Promise<ActionResult | void> {
  return runAction("adminDeleteApplicationAction", async () => {
    const by = correctionBy(await requireAdmin(), reason);
    const applicationId = baseSchemas.id.parse(id);

    const { candidateId, positionId } = await prisma.$transaction((tx) =>
      adminDeleteApplication(tx, by, applicationId),
    );

    invalidateApplicationProgress({
      applicationId,
      candidateId,
      positionId,
      deleted: true,
    });

    redirect(routes.admin.applications());
  });
}

export async function adminUpdateDecisionAction(
  applicationId: string,
  values: AdminDecisionFormData,
  reason: string,
): Promise<ActionResult> {
  return runAction("adminUpdateDecisionAction", async () => {
    const by = correctionBy(await requireAdmin(), reason);
    const id = baseSchemas.id.parse(applicationId);
    const payload = adminDecisionFormSchema.parse(values);

    const { candidateId, positionId } = await prisma.$transaction((tx) =>
      adminUpdateDecision(tx, by, id, payload),
    );

    invalidateApplicationProgress({
      applicationId: id,
      candidateId,
      positionId,
    });
  });
}

// ====================
// EXERCISES AND QUESTIONS
// ====================

export async function adminUpdateExerciseAction(
  id: string,
  values: AdminExerciseFormData,
  reason: string,
): Promise<ActionResult> {
  return runAction("adminUpdateExerciseAction", async () => {
    const by = correctionBy(await requireAdmin(), reason);
    const exerciseId = baseSchemas.id.parse(id);
    const payload = adminExerciseFormSchema.parse(values);

    const { positionId } = await prisma.$transaction((tx) =>
      adminUpdateExercise(tx, by, exerciseId, payload),
    );

    invalidateExerciseCache({ exerciseId, positionId: positionId ?? undefined });
  });
}

export async function adminDeleteExerciseAction(
  id: string,
  reason: string,
): Promise<ActionResult | void> {
  return runAction("adminDeleteExerciseAction", async () => {
    const by = correctionBy(await requireAdmin(), reason);
    const exerciseId = baseSchemas.id.parse(id);

    const { positionId } = await prisma.$transaction((tx) =>
      adminDeleteExercise(tx, by, exerciseId),
    );

    invalidateExerciseCache({
      exerciseId,
      positionId: positionId ?? undefined,
      deleted: true,
    });

    redirect(routes.admin.exercises());
  });
}

export async function adminDeleteQuestionAction(
  id: string,
  reason: string,
): Promise<ActionResult | void> {
  return runAction("adminDeleteQuestionAction", async () => {
    const by = correctionBy(await requireAdmin(), reason);
    const questionId = baseSchemas.id.parse(id);

    const { exerciseIds, archiveUrl } = await prisma.$transaction((tx) =>
      adminDeleteQuestion(tx, by, questionId),
    );

    if (archiveUrl) {
      await deleteUnreferencedCodebaseArchives([archiveUrl]);
    }

    invalidateQuestionCache({ questionId });
    for (const exerciseId of exerciseIds) {
      invalidateExerciseCache({ exerciseId });
    }

    redirect(routes.admin.questions());
  });
}

// ====================
// SESSIONS AND FEEDBACKS
// ====================

export async function adminUpdateApplicationPhaseAction(
  id: string,
  values: AdminApplicationPhaseFormData,
  reason: string,
): Promise<ActionResult> {
  return runAction("adminUpdateApplicationPhaseAction", async () => {
    const by = correctionBy(await requireAdmin(), reason);
    const applicationPhaseId = baseSchemas.id.parse(id);
    const payload = adminApplicationPhaseFormSchema.parse(values);

    const result = await prisma.$transaction((tx) =>
      adminUpdateApplicationPhase(tx, by, applicationPhaseId, payload),
    );

    invalidateApplicationProgress(result);
  });
}

export async function adminDeleteApplicationPhaseAction(
  id: string,
  reason: string,
): Promise<ActionResult | void> {
  return runAction("adminDeleteApplicationPhaseAction", async () => {
    const by = correctionBy(await requireAdmin(), reason);
    const applicationPhaseId = baseSchemas.id.parse(id);

    const result = await prisma.$transaction((tx) =>
      adminDeleteApplicationPhase(tx, by, applicationPhaseId),
    );

    invalidateApplicationProgress(result);

    redirect(routes.admin.application(result.applicationId));
  });
}

export async function adminUpdateSessionAction(
  id: string,
  values: AdminSessionFormData,
  reason: string,
): Promise<ActionResult> {
  return runAction("adminUpdateSessionAction", async () => {
    const by = correctionBy(await requireAdmin(), reason);
    const sessionId = baseSchemas.id.parse(id);
    const payload = adminSessionFormSchema.parse(values);

    const result = await prisma.$transaction((tx) =>
      adminUpdateSession(tx, by, sessionId, payload),
    );

    invalidateSessionChange(result);
  });
}

export async function adminDeleteSessionAction(
  id: string,
  reason: string,
): Promise<ActionResult | void> {
  return runAction("adminDeleteSessionAction", async () => {
    const by = correctionBy(await requireAdmin(), reason);
    const sessionId = baseSchemas.id.parse(id);

    const result = await prisma.$transaction((tx) =>
      adminDeleteSession(tx, by, sessionId),
    );

    invalidateSessionChange(result, { deleted: true });

    redirect(routes.admin.sessions());
  });
}

export async function adminUpdateFeedbackAction(
  id: string,
  values: AdminFeedbackFormData,
  reason: string,
): Promise<ActionResult> {
  return runAction("adminUpdateFeedbackAction", async () => {
    const by = correctionBy(await requireAdmin(), reason);
    const feedbackId = baseSchemas.id.parse(id);
    const payload = adminFeedbackFormSchema.parse(values);

    const result = await prisma.$transaction((tx) =>
      adminUpdateFeedback(tx, by, feedbackId, payload),
    );

    invalidateFeedbackChange(result);
  });
}

export async function adminDeleteFeedbackAction(
  id: string,
  reason: string,
): Promise<ActionResult | void> {
  return runAction("adminDeleteFeedbackAction", async () => {
    const by = correctionBy(await requireAdmin(), reason);
    const feedbackId = baseSchemas.id.parse(id);

    const result = await prisma.$transaction((tx) =>
      adminDeleteFeedback(tx, by, feedbackId),
    );

    invalidateFeedbackChange(result);

    redirect(routes.admin.feedbacks());
  });
}
