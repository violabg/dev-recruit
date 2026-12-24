/**
 * Exercise attempt evaluation
 *
 * Asks the AI to score one answer of an exercise attempt. The answer and its
 * question are always read from the database: the caller only names them. The
 * proposal is kept in the feedback of the interviewer who asked for it.
 */

import { db } from "@/lib/db";
import { evaluationResultSchema, type EvaluationResult } from "../schemas";
import { answerToText } from "../utils/exercise-answer";
import { mapExerciseQuestionsToFlexible } from "../utils/question-utils";
import type { Actor } from "./actor";
import {
  ANSWER_EVALUATION_SYSTEM_PROMPT,
  buildAnswerEvaluationPrompt,
} from "./ai/evaluation-prompts";
import { generateStructured } from "./ai/generate";
import { openScoring, saveProposal } from "./exercise-scores";
import { findOrThrow } from "./find-or-throw";
import { UserError } from "./user-error";

/**
 * Score one answer of an exercise attempt with the AI, for an interviewer of
 * the session who has not sent their feedback yet.
 */
export async function proposeAnswerScore(
  actor: Actor,
  exerciseAttemptId: string,
  questionId: string,
): Promise<EvaluationResult> {
  const attempt = await findOrThrow(
    db.orm.public.ExerciseAttempt.where({ id: exerciseAttemptId })
      .select("phaseSessionId", "answers")
      .include("exercise", (e) =>
        e
          .select("id")
          .include("exerciseQuestions", (e) =>
            e.where({ questionId }).select("id").include("question"),
          ),
      )
      .first(),
    "Esercizio non trovato",
  );
  const scoring = await openScoring(db, actor, attempt.phaseSessionId);

  const [question] = mapExerciseQuestionsToFlexible(
    attempt.exercise.exerciseQuestions,
  );
  if (!question) {
    throw new UserError("Domanda non trovata in questo esercizio");
  }

  if (question.type === "codebase") {
    throw new UserError(
      "Le domande di tipo Codebase si valutano manualmente nei riscontri",
    );
  }

  const answer = answerToText(
    question,
    (attempt.answers as Record<string, unknown> | null)?.[questionId],
  );
  if (answer === null) {
    throw new UserError("Questa domanda non ha una risposta");
  }

  const proposal = await generateStructured({
    task: "evaluation",
    schema: evaluationResultSchema,
    system: ANSWER_EVALUATION_SYSTEM_PROMPT,
    prompt: buildAnswerEvaluationPrompt(question, answer),
    // Deterministic, reproducible scoring
    temperature: 0,
    seed: 42,
  });

  await db.transaction((tx) => saveProposal(tx, scoring, questionId, proposal));
  return proposal;
}
