"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth-server";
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
import { storageLogger } from "@/lib/services/logger";
import { deleteResumeFromR2 } from "@/lib/services/r2-storage";
import type { ActionResult } from "@/lib/utils/action-result";
import {
  invalidateApplicationPhaseCache,
  invalidateCandidateCache,
  invalidatePositionCache,
  invalidatePositionPhaseCache,
  invalidateQuestionCache,
  invalidateExerciseCache,
  invalidateSessionCache,
  invalidateSessionFeedbackCache,
} from "@/lib/utils/cache-utils";
import { runAction, UserError } from "../run-action";

// Admin corrections: administrators only (requireAdmin right after the session
// check, before parsing input). They write any field of any entity in any
// state and delete any entity except users, then invalidate the same caches as
// the flow action they override.

// ====================
// POSITIONS
// ====================

export async function adminUpdatePositionAction(
  positionId: string,
  values: AdminPositionFormData,
): Promise<ActionResult> {
  return runAction("adminUpdatePositionAction", async () => {
    await requireAdmin();
    const id = baseSchemas.id.parse(positionId);
    const payload = adminPositionFormSchema.parse(values);

    await adminUpdatePosition(id, payload);
    invalidatePositionCache(id);
  });
}

export async function adminDeletePositionAction(
  positionId: string,
): Promise<ActionResult | void> {
  return runAction("adminDeletePositionAction", async () => {
    await requireAdmin();
    const id = baseSchemas.id.parse(positionId);

    await adminDeletePosition(id);
    invalidatePositionCache(id, { deleted: true });

    redirect("/admin/positions" as never);
  });
}

export async function adminUpdatePositionPhaseAction(
  phaseId: string,
  values: PositionPhaseFormData,
): Promise<ActionResult> {
  return runAction("adminUpdatePositionPhaseAction", async () => {
    await requireAdmin();
    const id = baseSchemas.id.parse(phaseId);
    const payload = positionPhaseFormSchema.parse(values);

    const phase = await prisma.positionPhase.findUnique({
      where: { id },
      select: { positionId: true },
    });
    if (!phase) {
      throw new UserError("Elemento non trovato");
    }

    await adminUpdatePositionPhase(id, payload);
    invalidatePositionPhaseCache(phase.positionId, id);
  });
}

export async function adminDeletePositionPhaseAction(
  phaseId: string,
): Promise<ActionResult | void> {
  return runAction("adminDeletePositionPhaseAction", async () => {
    await requireAdmin();
    const id = baseSchemas.id.parse(phaseId);

    const phase = await prisma.positionPhase.findUnique({
      where: { id },
      select: { positionId: true },
    });
    if (!phase) {
      throw new UserError("Elemento non trovato");
    }

    await adminDeletePositionPhase(id);
    invalidatePositionPhaseCache(phase.positionId, id, { deleted: true });

    redirect("/admin/positions" as never);
  });
}

// ====================
// CANDIDATES
// ====================

export async function adminUpdateCandidateAction(
  id: string,
  values: AdminCandidateFormData,
): Promise<ActionResult> {
  return runAction("adminUpdateCandidateAction", async () => {
    await requireAdmin();
    const candidateId = baseSchemas.id.parse(id);
    const payload = adminCandidateFormSchema.parse(values);

    const { positionIds } = await prisma.$transaction((tx) =>
      adminUpdateCandidate(tx, candidateId, payload),
    );

    invalidateCandidateCache({ candidateId, positionIds });
  });
}

export async function adminDeleteCandidateAction(
  id: string,
): Promise<ActionResult | void> {
  return runAction("adminDeleteCandidateAction", async () => {
    await requireAdmin();
    const candidateId = baseSchemas.id.parse(id);

    const { positionIds, resumeUrl } = await prisma.$transaction((tx) =>
      adminDeleteCandidate(tx, candidateId),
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

    redirect("/admin/candidates" as never);
  });
}

// ====================
// APPLICATIONS AND DECISIONS
// ====================

export async function adminUpdateApplicationAction(
  id: string,
  values: AdminApplicationFormData,
): Promise<ActionResult> {
  return runAction("adminUpdateApplicationAction", async () => {
    await requireAdmin();
    const applicationId = baseSchemas.id.parse(id);
    const payload = adminApplicationFormSchema.parse(values);

    const { candidateId, positionId } = await prisma.$transaction((tx) =>
      adminUpdateApplication(tx, applicationId, payload),
    );

    invalidateCandidateCache({ candidateId, positionId, applicationId });
    invalidateApplicationPhaseCache({
      applicationId,
      candidateId,
      positionId,
    });
  });
}

export async function adminDeleteApplicationAction(
  id: string,
): Promise<ActionResult | void> {
  return runAction("adminDeleteApplicationAction", async () => {
    await requireAdmin();
    const applicationId = baseSchemas.id.parse(id);

    const { candidateId, positionId } = await prisma.$transaction((tx) =>
      adminDeleteApplication(tx, applicationId),
    );

    invalidateCandidateCache({
      candidateId,
      positionId,
      applicationId,
      deleted: true,
    });
    invalidateApplicationPhaseCache({
      applicationId,
      candidateId,
      positionId,
    });

    redirect("/admin/applications" as never);
  });
}

export async function adminUpdateDecisionAction(
  applicationId: string,
  values: AdminDecisionFormData,
): Promise<ActionResult> {
  return runAction("adminUpdateDecisionAction", async () => {
    await requireAdmin();
    const id = baseSchemas.id.parse(applicationId);
    const payload = adminDecisionFormSchema.parse(values);

    const { candidateId, positionId } = await prisma.$transaction((tx) =>
      adminUpdateDecision(tx, id, payload),
    );

    invalidateCandidateCache({ candidateId, positionId, applicationId: id });
    invalidateApplicationPhaseCache({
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
): Promise<ActionResult> {
  return runAction("adminUpdateExerciseAction", async () => {
    await requireAdmin();
    const exerciseId = baseSchemas.id.parse(id);
    const payload = adminExerciseFormSchema.parse(values);

    const { positionId } = await prisma.$transaction((tx) =>
      adminUpdateExercise(tx, exerciseId, payload),
    );

    invalidateExerciseCache({ exerciseId, positionId: positionId ?? undefined });
  });
}

export async function adminDeleteExerciseAction(
  id: string,
): Promise<ActionResult | void> {
  return runAction("adminDeleteExerciseAction", async () => {
    await requireAdmin();
    const exerciseId = baseSchemas.id.parse(id);

    const { positionId } = await prisma.$transaction((tx) =>
      adminDeleteExercise(tx, exerciseId),
    );

    invalidateExerciseCache({
      exerciseId,
      positionId: positionId ?? undefined,
      deleted: true,
    });

    redirect("/admin/exercises" as never);
  });
}

export async function adminDeleteQuestionAction(
  id: string,
): Promise<ActionResult | void> {
  return runAction("adminDeleteQuestionAction", async () => {
    await requireAdmin();
    const questionId = baseSchemas.id.parse(id);

    const { exerciseIds } = await prisma.$transaction((tx) =>
      adminDeleteQuestion(tx, questionId),
    );

    invalidateQuestionCache({ questionId });
    for (const exerciseId of exerciseIds) {
      invalidateExerciseCache({ exerciseId });
    }

    redirect("/admin/questions" as never);
  });
}

// ====================
// SESSIONS AND FEEDBACKS
// ====================

export async function adminUpdateApplicationPhaseAction(
  id: string,
  values: AdminApplicationPhaseFormData,
): Promise<ActionResult> {
  return runAction("adminUpdateApplicationPhaseAction", async () => {
    await requireAdmin();
    const applicationPhaseId = baseSchemas.id.parse(id);
    const payload = adminApplicationPhaseFormSchema.parse(values);

    const result = await prisma.$transaction((tx) =>
      adminUpdateApplicationPhase(tx, applicationPhaseId, payload),
    );

    invalidateApplicationPhaseCache({
      applicationId: result.applicationId,
      candidateId: result.candidateId,
      positionId: result.positionId,
      applicationPhaseId: result.applicationPhaseId,
    });
    invalidateCandidateCache({
      candidateId: result.candidateId,
      positionId: result.positionId,
      applicationId: result.applicationId,
    });
  });
}

export async function adminDeleteApplicationPhaseAction(
  id: string,
): Promise<ActionResult | void> {
  return runAction("adminDeleteApplicationPhaseAction", async () => {
    await requireAdmin();
    const applicationPhaseId = baseSchemas.id.parse(id);

    const result = await prisma.$transaction((tx) =>
      adminDeleteApplicationPhase(tx, applicationPhaseId),
    );

    invalidateApplicationPhaseCache({
      applicationId: result.applicationId,
      candidateId: result.candidateId,
      positionId: result.positionId,
      applicationPhaseId: result.applicationPhaseId,
    });
    invalidateCandidateCache({
      candidateId: result.candidateId,
      positionId: result.positionId,
      applicationId: result.applicationId,
    });

    redirect(`/admin/applications/${result.applicationId}` as never);
  });
}

export async function adminUpdateSessionAction(
  id: string,
  values: AdminSessionFormData,
): Promise<ActionResult> {
  return runAction("adminUpdateSessionAction", async () => {
    await requireAdmin();
    const sessionId = baseSchemas.id.parse(id);
    const payload = adminSessionFormSchema.parse(values);

    const result = await prisma.$transaction((tx) =>
      adminUpdateSession(tx, sessionId, payload),
    );

    invalidateSessionCache({
      sessionId: result.sessionId,
      applicationPhaseId: result.applicationPhaseId,
      applicationId: result.applicationId,
      candidateId: result.candidateId,
      positionId: result.positionId,
    });
    invalidateApplicationPhaseCache({
      applicationId: result.applicationId,
      candidateId: result.candidateId,
      positionId: result.positionId,
      applicationPhaseId: result.applicationPhaseId,
    });
    invalidateCandidateCache({
      candidateId: result.candidateId,
      positionId: result.positionId,
      applicationId: result.applicationId,
    });
  });
}

export async function adminDeleteSessionAction(
  id: string,
): Promise<ActionResult | void> {
  return runAction("adminDeleteSessionAction", async () => {
    await requireAdmin();
    const sessionId = baseSchemas.id.parse(id);

    const result = await prisma.$transaction((tx) =>
      adminDeleteSession(tx, sessionId),
    );

    invalidateSessionCache({
      sessionId: result.sessionId,
      applicationPhaseId: result.applicationPhaseId,
      applicationId: result.applicationId,
      candidateId: result.candidateId,
      positionId: result.positionId,
      deleted: true,
    });
    invalidateApplicationPhaseCache({
      applicationId: result.applicationId,
      candidateId: result.candidateId,
      positionId: result.positionId,
      applicationPhaseId: result.applicationPhaseId,
    });
    invalidateCandidateCache({
      candidateId: result.candidateId,
      positionId: result.positionId,
      applicationId: result.applicationId,
    });

    redirect("/admin/sessions" as never);
  });
}

export async function adminUpdateFeedbackAction(
  id: string,
  values: AdminFeedbackFormData,
): Promise<ActionResult> {
  return runAction("adminUpdateFeedbackAction", async () => {
    await requireAdmin();
    const feedbackId = baseSchemas.id.parse(id);
    const payload = adminFeedbackFormSchema.parse(values);

    const result = await prisma.$transaction((tx) =>
      adminUpdateFeedback(tx, feedbackId, payload),
    );

    invalidateSessionFeedbackCache({
      sessionId: result.sessionId,
      applicationPhaseId: result.applicationPhaseId,
      applicationId: result.applicationId,
    });
    invalidateApplicationPhaseCache({
      applicationId: result.applicationId,
      candidateId: result.candidateId,
      positionId: result.positionId,
      applicationPhaseId: result.applicationPhaseId,
    });
    invalidateCandidateCache({
      candidateId: result.candidateId,
      positionId: result.positionId,
      applicationId: result.applicationId,
    });
  });
}

export async function adminDeleteFeedbackAction(
  id: string,
): Promise<ActionResult | void> {
  return runAction("adminDeleteFeedbackAction", async () => {
    await requireAdmin();
    const feedbackId = baseSchemas.id.parse(id);

    const result = await prisma.$transaction((tx) =>
      adminDeleteFeedback(tx, feedbackId),
    );

    invalidateSessionFeedbackCache({
      sessionId: result.sessionId,
      applicationPhaseId: result.applicationPhaseId,
      applicationId: result.applicationId,
    });
    invalidateApplicationPhaseCache({
      applicationId: result.applicationId,
      candidateId: result.candidateId,
      positionId: result.positionId,
      applicationPhaseId: result.applicationPhaseId,
    });
    invalidateCandidateCache({
      candidateId: result.candidateId,
      positionId: result.positionId,
      applicationId: result.applicationId,
    });

    redirect("/admin/feedbacks" as never);
  });
}
