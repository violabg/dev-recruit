/**
 * Exercise attempt evaluation
 *
 * Scores the answers of a completed exercise attempt and stores the resulting
 * Evaluation. Answers and questions are always read from the database: the
 * caller only says which exercise attempt (and which question) to evaluate.
 */

import prisma from "../prisma";
import {
  evaluationResultSchema,
  overallEvaluationSchema,
  type AnswerEvaluations,
  type EvaluationResult,
  type OverallEvaluation,
  type SavedQuestion,
} from "../schemas";
import { answerToText } from "../utils/exercise-answer";
export { answerToText } from "../utils/exercise-answer";
import { mapExerciseQuestionsToFlexible, resolveMultipleChoiceAnswer } from "../utils/question-utils";
import {
  ANSWER_EVALUATION_SYSTEM_PROMPT,
  buildAnswerEvaluationPrompt,
  buildOverallEvaluationPrompt,
  OVERALL_EVALUATION_SYSTEM_PROMPT,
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

export type QuestionEvaluation = EvaluationResult & { maxScore: number };

type StoredAnswers = Record<string, unknown>;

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
 * The AI scoring and the final evaluation of an exercise: the session's panel
 * or an admin.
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

async function loadExerciseAttempt(exerciseAttemptId: string) {
  const exerciseAttempt = await findOrThrow(
    prisma.exerciseAttempt.findUnique({
      where: { id: exerciseAttemptId },
      select: {
        id: true,
        answers: true,
        status: true,
        evaluation: { select: { id: true } },
        exercise: {
          select: {
            title: true,
            exerciseQuestions: {
              orderBy: { order: "asc" },
              select: { order: true, question: true },
            },
          },
        },
      },
    }),
    "Esercizio non trovato",
  );

  const questions: SavedQuestion[] = mapExerciseQuestionsToFlexible(
    exerciseAttempt.exercise.exerciseQuestions,
  );
  const answers = (exerciseAttempt.answers as StoredAnswers | null) ?? {};

  return { exerciseAttempt, questions, answers };
}

type PerQuestionResults = Record<
  string,
  Pick<QuestionEvaluation, "score" | "strengths" | "weaknesses">
>;

/** Ids of the AI-evaluable questions of the exercise attempt that have an answer */
function answeredQuestionIds(
  questions: SavedQuestion[],
  answers: StoredAnswers,
): Set<string> {
  return new Set(
    questions
      .filter(
        (q) => q.type !== "codebase" && answerToText(q, answers[q.dbId]) !== null,
      )
      .map((q) => q.dbId),
  );
}

/**
 * Stored per-answer detail: for each question id only score (0-10),
 * strengths and weaknesses.
 */
function toAnswerEvaluations(results: PerQuestionResults): AnswerEvaluations {
  return Object.fromEntries(
    Object.entries(results).map(([questionId, result]) => [
      questionId,
      {
        score: result.score,
        strengths: result.strengths,
        weaknesses: result.weaknesses,
      },
    ]),
  );
}

/**
 * Score one answer of an exercise attempt with the AI evaluator.
 */
export async function evaluateExerciseAttemptAnswer(
  exerciseAttemptId: string,
  questionId: string,
): Promise<QuestionEvaluation> {
  const { questions, answers } = await loadExerciseAttempt(exerciseAttemptId);

  const question = questions.find((q) => q.dbId === questionId);
  if (!question) {
    throw new UserError("Domanda non trovata in questo esercizio");
  }

  if (question.type === "codebase") {
    throw new UserError(
      "Le domande di tipo Codebase si valutano manualmente nei riscontri",
    );
  }

  const answer = answerToText(question, answers[questionId]);
  if (answer === null) {
    throw new UserError("Il candidato non ha risposto a questa domanda");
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

/**
 * Build the overall evaluation from the per-question results and store it.
 * `questionEvaluations` is keyed by question id; ids that do not belong to an
 * answered question of this exercise attempt are rejected.
 */
export async function completeExerciseAttemptEvaluation(params: {
  exerciseAttemptId: string;
  questionEvaluations: PerQuestionResults;
  userId: string;
}): Promise<{
  evaluationId: string;
  overall: OverallEvaluation;
  exerciseScore: number;
}> {
  const { exerciseAttemptId, questionEvaluations, userId } = params;
  const { exerciseAttempt, questions, answers } =
    await loadExerciseAttempt(exerciseAttemptId);

  if (exerciseAttempt.evaluation) {
    throw new UserError("Esiste già una valutazione per questo esercizio");
  }

  const evaluableQuestions = questions.filter((q) => q.type !== "codebase");
  const answeredIds = answeredQuestionIds(evaluableQuestions, answers);

  const evaluated = Object.entries(questionEvaluations);
  if (evaluated.length === 0) {
    throw new UserError("Nessuna risposta valutata");
  }
  if (evaluated.some(([questionId]) => !answeredIds.has(questionId))) {
    throw new UserError("La valutazione contiene domande non valide");
  }

  if (exerciseAttempt.status !== "completed") {
    throw new UserError("Attendi la consegna dell’esercizio.");
  }
  if (evaluated.length !== answeredIds.size) {
    throw new UserError("Valuta tutte le risposte prima di completare.");
  }
  for (const question of evaluableQuestions) {
    if (question.type !== "multiple_choice" || !answeredIds.has(question.dbId)) continue;
    const resolved = resolveMultipleChoiceAnswer(question, answers[question.dbId]);
    if (resolved?.isCorrect == null) throw new UserError("Risposta a scelta multipla non valida");
    questionEvaluations[question.dbId] = {
      score: resolved.isCorrect ? QUESTION_MAX_SCORE : 0,
      strengths: [],
      weaknesses: [],
    };
  }
  const results = Object.values(questionEvaluations);
  const exerciseScore = computeExerciseScore(results);

  const overall = await generateStructured({
    task: "overall_evaluation",
    schema: overallEvaluationSchema,
    system: OVERALL_EVALUATION_SYSTEM_PROMPT,
    prompt: buildOverallEvaluationPrompt({
      answeredCount: answeredIds.size,
      totalCount: evaluableQuestions.length,
      percentageScore: exerciseScore,
      evaluations: results,
    }),
    temperature: 0,
    seed: 42,
  });

  const evaluation = await prisma.evaluation.create({
    data: {
      title: exerciseAttempt.exercise.title,
      exerciseAttemptId: exerciseAttempt.id,
      evaluation: overall.evaluation,
      strengths: overall.strengths,
      weaknesses: overall.weaknesses,
      recommendation: overall.recommendation,
      fitScore: Math.round(overall.fitScore / 10), // 0-100 -> 0-10
      exerciseScore,
      // Per-answer detail, shown again when the evaluation is reopened
      answerEvaluations: toAnswerEvaluations(questionEvaluations),
      createdBy: userId,
    },
    select: { id: true },
  });

  return { evaluationId: evaluation.id, overall, exerciseScore };
}

/**
 * Store the per-answer detail on an evaluation saved without it.
 * The per-question results come from evaluateExerciseAttemptAnswer; this function
 * neither calls the AI nor recomputes a score: it writes `answerEvaluations`
 * only, so exerciseScore, fitScore and the overall texts never change.
 */
export async function recalculateAnswerEvaluations(params: {
  exerciseAttemptId: string;
  questionEvaluations: PerQuestionResults;
}): Promise<{ evaluationId: string; answerEvaluations: AnswerEvaluations }> {
  const { exerciseAttemptId, questionEvaluations } = params;
  const { questions, answers } = await loadExerciseAttempt(exerciseAttemptId);

  const evaluation = await prisma.evaluation.findUnique({
    where: { exerciseAttemptId },
    select: { id: true },
  });
  if (!evaluation) {
    throw new UserError("Valutazione non trovata");
  }

  const evaluated = Object.keys(questionEvaluations);
  if (evaluated.length === 0) {
    throw new UserError("Nessuna risposta valutata");
  }

  const answeredIds = answeredQuestionIds(questions, answers);
  if (evaluated.some((questionId) => !answeredIds.has(questionId))) {
    throw new UserError("Una o più domande non hanno una risposta");
  }

  const answerEvaluations = toAnswerEvaluations(questionEvaluations);

  await prisma.evaluation.update({
    where: { id: evaluation.id },
    data: { answerEvaluations },
  });

  return { evaluationId: evaluation.id, answerEvaluations };
}
