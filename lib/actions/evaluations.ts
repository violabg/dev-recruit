"use server";

import { currentResumeFilter } from "../services/resume-version";

import { requireUser } from "../auth-server";
import prisma from "../prisma";
import {
  exerciseAttemptEvaluationInputSchema,
  baseSchemas,
  recalculateAnswerEvaluationsSchema,
  resumeEvaluationRequestSchema,
  saveExerciseScoresSchema,
} from "../schemas";
import { toActor } from "../services/actor";
import { saveExerciseScores } from "../services/exercise-scores";
import {
  assertAttemptConductor,
  completeExerciseAttemptEvaluation,
  evaluateExerciseAttemptAnswer,
  recalculateAnswerEvaluations,
} from "../services/exercise-attempt-evaluation";
import {
  invalidateCandidateCache,
  invalidateEvaluationCache,
  invalidateFeedbackChange,
} from "../utils/cache-utils";
import { runAction, UserError } from "./run-action";

/**
 * Score one answer of an exercise attempt. The answer and the question are read on
 * the server; the client only names them.
 */
export async function evaluateExerciseAttemptAnswerAction(
  exerciseAttemptId: string,
  questionId: string,
) {
  return runAction("evaluateExerciseAttemptAnswerAction", async () => {
    const user = await requireUser();
    const attemptId = baseSchemas.id.parse(exerciseAttemptId);
    await assertAttemptConductor(prisma, toActor(user), attemptId);

    const evaluation = await evaluateExerciseAttemptAnswer(
      attemptId,
      baseSchemas.id.parse(questionId),
    );

    return { evaluation };
  });
}

/**
 * Generate the overall evaluation of an exercise attempt from the per-question
 * results and store it. The exercise score is computed on the server.
 */
export async function completeExerciseAttemptEvaluationAction(input: unknown) {
  return runAction("completeExerciseAttemptEvaluationAction", async () => {
    const user = await requireUser();
    const { exerciseAttemptId, questionEvaluations } =
      exerciseAttemptEvaluationInputSchema.parse(input);
    await assertAttemptConductor(prisma, toActor(user), exerciseAttemptId);

    const result = await completeExerciseAttemptEvaluation({
      exerciseAttemptId,
      questionEvaluations,
      userId: user.id,
    });

    invalidateEvaluationCache({
      evaluationId: result.evaluationId,
      exerciseAttemptId,
    });

    return result;
  });
}

/**
 * Read back the CV evaluation that the stream route has just stored, and
 * expire the caches that follow it (evaluation, candidate, application path).
 * A Server Action, so the panel gets the stored evaluation in the same
 * response instead of depending on the page cache being refreshed.
 */
export async function syncResumeEvaluationAction(input: unknown) {
  return runAction("syncResumeEvaluationAction", async () => {
    const user = await requireUser();
    if (user.actor === "interviewer") throw new UserError("Accesso non disponibile");
    const { candidateId, positionId } =
      resumeEvaluationRequestSchema.parse(input);

    const candidate = await prisma.candidate.findUniqueOrThrow({
      where: { id: candidateId },
      select: { resumeUrl: true },
    });
    const evaluation = await prisma.evaluation.findFirst({
      where: { candidateId, positionId, exerciseAttemptId: null, ...currentResumeFilter(candidate.resumeUrl) },
      select: {
        id: true,
        fitScore: true,
        strengths: true,
        weaknesses: true,
        evaluation: true,
      },
    });

    const application = await prisma.application.findUnique({
      where: { candidateId_positionId: { candidateId, positionId } },
      select: { id: true },
    });

    invalidateEvaluationCache({ candidateId });
    invalidateCandidateCache({
      candidateId,
      positionId,
      applicationId: application?.id,
    });

    return { evaluation };
  });
}

/**
 * Store the per-answer detail ("Ricalcola dettaglio risposte") on an
 * evaluation saved without it. Only answerEvaluations is written: exerciseScore
 * and fitScore stay as they were.
 */
export async function recalculateAnswerEvaluationsAction(input: unknown) {
  return runAction("recalculateAnswerEvaluationsAction", async () => {
    const user = await requireUser();
    const { exerciseAttemptId, questionEvaluations } =
      recalculateAnswerEvaluationsSchema.parse(input);
    await assertAttemptConductor(prisma, toActor(user), exerciseAttemptId);

    const result = await recalculateAnswerEvaluations({
      exerciseAttemptId,
      questionEvaluations,
    });

    invalidateEvaluationCache({
      evaluationId: result.evaluationId,
      exerciseAttemptId,
    });

    return result;
  });
}

/**
 * Saves the user's own points of the session's exercise in their feedback,
 * until they send it.
 */
export async function saveExerciseScoresAction(input: unknown) {
  return runAction("saveExerciseScoresAction", async () => {
    const user = await requireUser();
    const payload = saveExerciseScoresSchema.parse(input);

    const refs = await prisma.$transaction((tx) =>
      saveExerciseScores(tx, toActor(user), payload),
    );

    invalidateFeedbackChange(refs);
  });
}
