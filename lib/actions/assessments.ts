"use server";

import { submitAnswerSchema } from "@/lib/schemas";
import { acceptsAnswers, assessmentState } from "@/lib/utils/assessment-utils";
import { requireUser } from "../auth-server";
import prisma from "../prisma";
import { Prisma } from "../prisma/client";
import { assertTokenLive } from "../services/session-tests";
import { invalidateAssessmentCache } from "../utils/cache-utils";
import { runAction, UserError } from "./run-action";

// ============================================================================
// Candidate-facing actions. Public by design: the assessment token in the URL
// is the credential, so these never call requireUser(). The token is valid only
// while its session is in progress.
// ============================================================================

/** Mark an assessment as completed. Running out of time ends here too. */
async function closeAssessment(assessmentId: string) {
  await prisma.assessment.update({
    where: { id: assessmentId },
    data: { status: "completed", completedAt: new Date() },
  });
  invalidateAssessmentCache({ assessmentId });
}

export async function startAssessmentAction(token: string) {
  return runAction("startAssessmentAction", async () => {
    const assessment = await assertTokenLive(prisma, token);

    if (assessment.status !== "pending") {
      return {
        startedAt:
          assessment.startedAt?.toISOString() ?? new Date().toISOString(),
      };
    }

    const startedAt = new Date();

    await prisma.assessment.update({
      where: { id: assessment.id },
      data: { status: "in_progress", startedAt },
    });

    invalidateAssessmentCache({ assessmentId: assessment.id });

    return { startedAt: startedAt.toISOString() };
  });
}

export async function submitAnswerAction(
  token: string,
  questionId: string,
  answer: Prisma.JsonValue,
) {
  return runAction("submitAnswerAction", async () => {
    const parsed = submitAnswerSchema.parse({ token, questionId, answer });
    const assessment = await assertTokenLive(prisma, parsed.token);

    const quiz = await prisma.quiz.findUnique({
      where: { id: assessment.quizId },
      select: { quizQuestions: { select: { questionId: true } } },
    });

    if (
      !quiz?.quizQuestions.some(
        (link) => link.questionId === parsed.questionId,
      )
    ) {
      throw new UserError("Domanda non valida per questo test");
    }

    const state = assessmentState({
      status: assessment.status,
      startedAt: assessment.startedAt,
      timeLimit: assessment.timeLimit,
    });

    if (state === "completed" || state === "cancelled") {
      throw new UserError("Il test è già concluso");
    }

    if (
      !acceptsAnswers({
        status: assessment.status,
        startedAt: assessment.startedAt,
        timeLimit: assessment.timeLimit,
      })
    ) {
      await closeAssessment(assessment.id);
      throw new UserError("Il tempo a disposizione è scaduto");
    }

    const currentAnswers =
      (assessment.answers as Record<string, Prisma.JsonValue>) ?? {};

    await prisma.assessment.update({
      where: { id: assessment.id },
      data: {
        answers: { ...currentAnswers, [parsed.questionId]: parsed.answer },
      },
    });

    invalidateAssessmentCache({ assessmentId: assessment.id });
  });
}

export async function completeAssessmentAction(token: string) {
  return runAction("completeAssessmentAction", async () => {
    const assessment = await assertTokenLive(prisma, token);

    // Already closed: keep the original completion time and never reopen a
    // cancelled assessment
    if (
      assessment.status === "completed" ||
      assessment.status === "cancelled"
    ) {
      return;
    }

    await closeAssessment(assessment.id);
  });
}

/**
 * Close an in-progress assessment whose time limit has passed, so the
 * dashboard stops showing it as running. It ends as "completed": the answers
 * given before time ran out still count.
 */
export async function closeExpiredAssessmentAction(assessmentId: string) {
  return runAction("closeExpiredAssessmentAction", async () => {
    await requireUser();

    const assessment = await prisma.assessment.findUnique({
      where: { id: assessmentId },
      select: {
        id: true,
        status: true,
        startedAt: true,
        quiz: { select: { timeLimit: true } },
      },
    });

    if (!assessment) {
      throw new UserError("Test non trovato");
    }

    const expired =
      assessmentState({
        status: assessment.status,
        startedAt: assessment.startedAt,
        timeLimit: assessment.quiz.timeLimit,
      }) === "expired";

    if (expired) {
      await closeAssessment(assessment.id);
    }

    return { closed: expired };
  });
}
