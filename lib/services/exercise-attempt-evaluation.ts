/**
 * Exercise attempt evaluation
 *
 * Scores one answer of an exercise attempt with the AI. The answer and its
 * question are always read from the database: the caller only names them.
 */

import prisma from "../prisma";
import {
  evaluationResultSchema,
  type EvaluationResult,
} from "../schemas";
import { answerToText } from "../utils/exercise-answer";
import { mapExerciseQuestionsToFlexible } from "../utils/question-utils";
import {
  ANSWER_EVALUATION_SYSTEM_PROMPT,
  buildAnswerEvaluationPrompt,
} from "./ai/evaluation-prompts";
import { generateStructured } from "./ai/generate";
import { assertConductor } from "./access";
import type { Actor } from "./actor";
import type { DbClient } from "./applications";
import { findOrThrow } from "./find-or-throw";
import { loadSession } from "./sessions";
import { UserError } from "./user-error";

/** Maximum score of a single question */
export const QUESTION_MAX_SCORE = 10;

type QuestionEvaluation = EvaluationResult & { maxScore: number };

/**
 * Exercise score as a 0-100 percentage of the points available on the
 * evaluated questions.
 */
export function computeExerciseScore(
  evaluations: Pick<QuestionEvaluation, "score">[],
): number {
  if (evaluations.length === 0) return 0;
  const total = evaluations.reduce((sum, item) => sum + item.score, 0);
  const max = evaluations.length * QUESTION_MAX_SCORE;
  return Math.round((total / max) * 100);
}

/**
 * The AI scoring of an exercise's answers: the session's panel or an admin.
 */
export async function assertAttemptConductor(
  db: DbClient,
  actor: Actor,
  exerciseAttemptId: string,
): Promise<void> {
  const { phaseSessionId } = await findOrThrow(
    db.exerciseAttempt.findUnique({
      where: { id: exerciseAttemptId },
      select: { phaseSessionId: true },
    }),
    "Esercizio non trovato",
  );
  await assertConductor(db, actor, await loadSession(db, phaseSessionId));
}

/**
 * Score one answer of an exercise attempt with the AI evaluator.
 */
export async function evaluateExerciseAttemptAnswer(
  exerciseAttemptId: string,
  questionId: string,
): Promise<QuestionEvaluation> {
  const attempt = await findOrThrow(
    prisma.exerciseAttempt.findUnique({
      where: { id: exerciseAttemptId },
      select: {
        answers: true,
        exercise: {
          select: {
            exerciseQuestions: {
              where: { questionId },
              select: { question: true },
            },
          },
        },
      },
    }),
    "Esercizio non trovato",
  );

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

  const result = await generateStructured({
    task: "evaluation",
    schema: evaluationResultSchema,
    system: ANSWER_EVALUATION_SYSTEM_PROMPT,
    prompt: buildAnswerEvaluationPrompt(question, answer),
    // Deterministic, reproducible scoring
    temperature: 0,
    seed: 42,
  });

  return { ...result, maxScore: QUESTION_MAX_SCORE };
}
