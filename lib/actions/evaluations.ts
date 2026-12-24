"use server";

import { currentResumeFilter } from "../services/resume-version";

import { requireUser } from "../auth-server";
import { db } from "@/lib/db";
import {
  baseSchemas,
  resumeEvaluationRequestSchema,
  saveExerciseScoresSchema,
} from "../schemas";
import { toActor } from "../services/actor";
import { saveExerciseScores } from "../services/exercise-scores";
import {
  assertAttemptConductor,
  evaluateExerciseAttemptAnswer,
} from "../services/exercise-attempt-evaluation";
import {
  invalidateCandidateCache,
  invalidateEvaluationCache,
  invalidateFeedbackDraft,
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
    await assertAttemptConductor(db, toActor(user), attemptId);

    const evaluation = await evaluateExerciseAttemptAnswer(
      attemptId,
      baseSchemas.id.parse(questionId),
    );

    return { evaluation };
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

    const candidate = await db.orm.public.Candidate.where({ id: candidateId })
      .select("resumeUrl")
      .firstOrThrow();
    const evaluation = await db.orm.public.Evaluation.where({
      candidateId,
      positionId,
      exerciseAttemptId: null,
    })
      .where(currentResumeFilter(candidate.resumeUrl))
      .select("id", "fitScore", "strengths", "weaknesses", "evaluation")
      .first();

    invalidateEvaluationCache({ candidateId });
    invalidateCandidateCache({ candidateId });

    return { evaluation };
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

    await db.transaction((tx) =>
      saveExerciseScores(tx, toActor(user), payload),
    );

    invalidateFeedbackDraft();
  });
}
