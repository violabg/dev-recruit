/**
 * Shared utilities for Question entity operations
 * Used by both exercise and question actions/data layers
 */
import type { FlexibleQuestion, SavedQuestion } from "@/lib/schemas";

type QuestionRow = {
  id: string;
  type: string;
  question: string;
  keywords: readonly string[];
  explanation: string | null;
  options: readonly string[];
  correctAnswer: number | null;
  sampleAnswer: string | null;
  codeSnippet: string | null;
  sampleSolution: string | null;
  language: string | null;
  repositoryUrl?: string | null;
  archiveUrl?: string | null;
  archiveName?: string | null;
  archiveSize?: number | null;
  timeLimit?: number | null;
  isFavorite: boolean;
};

/**
 * Database row → question of the exercise editor: `dbId` is the row id and
 * null strings are absent values.
 */
export function toSavedQuestion(row: QuestionRow): SavedQuestion {
  return {
    dbId: row.id,
    type: row.type as SavedQuestion["type"],
    question: row.question,
    keywords: [...row.keywords],
    explanation: row.explanation || undefined,
    options: [...row.options],
    correctAnswer: row.correctAnswer ?? undefined,
    sampleAnswer: row.sampleAnswer || undefined,
    codeSnippet: row.codeSnippet || undefined,
    sampleSolution: row.sampleSolution || undefined,
    language: row.language || undefined,
    repositoryUrl: row.repositoryUrl || undefined,
    archiveUrl: row.archiveUrl || undefined,
    archiveName: row.archiveName || undefined,
    archiveSize: row.archiveSize ?? undefined,
    timeLimit: row.timeLimit ?? undefined,
    isFavorite: row.isFavorite,
  };
}

/** The questions an exercise links, in the order given */
export function mapExerciseQuestionsToFlexible(
  exerciseQuestions: { question: QuestionRow }[],
): SavedQuestion[] {
  return exerciseQuestions.map((link) => toSavedQuestion(link.question));
}

/**
 * The columns an update of a question writes. Built field by field, so
 * internal editor fields never reach the row; `isFavorite` is not among them,
 * as it is changed on its own.
 */
export function prepareQuestionForUpdate(question: FlexibleQuestion) {
  const repositoryUrl = question.repositoryUrl?.trim() || null;
  const archiveUrl = question.archiveUrl?.trim() || null;

  return {
    type: question.type,
    question: question.question,
    keywords: question.keywords || [],
    explanation: question.explanation,
    options: question.options || [],
    correctAnswer: question.correctAnswer,
    sampleAnswer: question.sampleAnswer,
    codeSnippet: question.codeSnippet,
    sampleSolution: question.sampleSolution,
    language: question.language,
    repositoryUrl,
    archiveUrl,
    archiveName: archiveUrl ? question.archiveName?.trim() || null : null,
    archiveSize: archiveUrl ? (question.archiveSize ?? null) : null,
    timeLimit:
      question.type === "codebase" ? (question.timeLimit ?? null) : null,
  };
}

/** The columns of a new question, with its author */
export function prepareQuestionForCreate(
  question: FlexibleQuestion,
  userId: string,
) {
  return {
    ...prepareQuestionForUpdate(question),
    isFavorite: question.isFavorite ?? false,
    createdBy: userId,
  };
}

/**
 * Splits an exercise's questions into Phase 1 (in-browser questions) and
 * Phase 2 (the optional codebase step shown at the end).
 */
export function splitExerciseQuestions<T extends Pick<FlexibleQuestion, "type">>(
  questions: readonly T[],
): { regularQuestions: T[]; codebaseQuestion: T | null } {
  const regularQuestions: T[] = [];
  let codebaseQuestion: T | null = null;

  for (const question of questions) {
    if (question.type === "codebase" && codebaseQuestion === null) {
      codebaseQuestion = question;
    } else if (question.type !== "codebase") {
      regularQuestions.push(question);
    }
  }

  return { regularQuestions, codebaseQuestion };
}

/** Orders non-codebase questions first (preserving order) and codebase last. */
export function orderCodebaseQuestionsLast<
  T extends Pick<FlexibleQuestion, "type">,
>(questions: readonly T[]): T[] {
  const regular = questions.filter((q) => q.type !== "codebase");
  const codebase = questions.filter((q) => q.type === "codebase");
  return [...regular, ...codebase];
}

export type ResolvedMultipleChoiceAnswer = {
  index: number;
  optionText: string;
  isCorrect: boolean | null;
};

/**
 * Resolves a candidate's stored multiple-choice answer (option index as string
 * or number) to the selected option text and whether it matches correctAnswer.
 * Returns null when the answer is absent or not a valid option index.
 */
export function resolveMultipleChoiceAnswer(
  question: { options?: readonly string[]; correctAnswer?: number | null },
  rawAnswer: unknown,
): ResolvedMultipleChoiceAnswer | null {
  const options = question.options;
  if (!options || options.length === 0) return null;

  let index: number;
  if (typeof rawAnswer === "number" && Number.isInteger(rawAnswer)) {
    index = rawAnswer;
  } else if (typeof rawAnswer === "string" && /^\d+$/.test(rawAnswer.trim())) {
    index = Number.parseInt(rawAnswer.trim(), 10);
  } else {
    return null;
  }

  if (index < 0 || index >= options.length) return null;

  const isCorrect =
    typeof question.correctAnswer === "number"
      ? index === question.correctAnswer
      : null;

  return { index, optionText: options[index], isCorrect };
}
