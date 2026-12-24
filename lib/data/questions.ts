import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { containsPattern, countRows } from "@/lib/db-query";
import type { FlexibleQuestion } from "../schemas";
import type { QuestionType } from "../schemas/base";
import { CacheTags, entityTag } from "../utils/cache-utils";
import { toPaging, pageMeta, type PageMeta } from "./pagination";

/**
 * Question entity from database with metadata
 */
export type QuestionWithMetadata = {
  id: string;
  type: QuestionType;
  question: string;
  keywords: readonly string[];
  explanation: string | null;
  options: readonly string[];
  correctAnswer: number | null;
  sampleAnswer: string | null;
  codeSnippet: string | null;
  sampleSolution: string | null;
  language: string | null;
  repositoryUrl: string | null;
  archiveUrl: string | null;
  archiveName: string | null;
  archiveSize: number | null;
  timeLimit: number | null;
  isFavorite: boolean;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * Favorite questions, most recent first. Cached: the exercise editor receives the
 * promise from the server render and a favorite toggle expires QUESTIONS.
 */
export const getFavoriteQuestions = cache(
  async (): Promise<QuestionWithMetadata[]> => {
    "use cache";
    cacheLife("hours");
    cacheTag(CacheTags.QUESTIONS);

    const questions = await db.orm.public.Question.where({ isFavorite: true })
      .orderBy((q) => q.createdAt.desc())
      .all();

    return questions as QuestionWithMetadata[];
  },
);

// ====================
// ADMIN READS
// ====================

export type AdminQuestionListItem = {
  id: string;
  type: QuestionType;
  question: string;
  isFavorite: boolean;
  exerciseCount: number;
  createdAt: Date;
};

/**
 * Paginated questions, searched by their text: the admin question list.
 * Tagged questions and exercises: an exercise that drops or links a question expires
 * both.
 */
export async function getQuestionsPage(
  params: { search?: string; page?: number; pageSize?: number } = {},
): Promise<PageMeta & {
  questions: AdminQuestionListItem[];
}> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.QUESTIONS, CacheTags.EXERCISES);

  const { search, page, pageSize } = params;
  const paging = toPaging(page, pageSize);
  const searchTerm = search?.trim();

  const matching = db.orm.public.Question.with(
    (q) =>
      searchTerm &&
      q.where((q) => q.question.ilike(containsPattern(searchTerm))),
  );

  const [rows, totalCount] = await Promise.all([
    matching
      .select("id", "type", "question", "isFavorite", "createdAt")
      .include("exerciseQuestions", (e) => e.count())
      .orderBy((q) => q.createdAt.desc())
      .offset(paging.skip)
      .limit(paging.take)
      .all(),
    countRows(matching),
  ]);

  return {
    questions: rows.map((row) => ({
      id: row.id,
      type: row.type as QuestionType,
      question: row.question,
      isFavorite: row.isFavorite,
      exerciseCount: row.exerciseQuestions,
      createdAt: row.createdAt,
    })),
    ...pageMeta(totalCount, paging),
  };
}

type QuestionRowForEditor = {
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
  repositoryUrl: string | null;
  archiveUrl: string | null;
  archiveName: string | null;
  archiveSize: number | null;
  timeLimit: number | null;
  isFavorite: boolean;
};

/**
 * Database row → question of the exercise editor: `dbId` is the row id and null
 * strings are absent values.
 */
function toFlexibleQuestion(row: QuestionRowForEditor): FlexibleQuestion {
  return {
    dbId: row.id,
    type: row.type as FlexibleQuestion["type"],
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

/**
 * One question with the exercises that contain it, or null when missing.
 * Tagged questions and exercises: invalidated by their change helpers.
 */
export async function getQuestionAdminDetail(
  id: string,
): Promise<
  | (AdminQuestionListItem & {
      exercises: { id: string; title: string }[];
      data: FlexibleQuestion;
    })
  | null
> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.QUESTIONS, CacheTags.EXERCISES, entityTag.question(id));

  const row = await db.orm.public.Question.where({ id })
    .select(
      "id",
      "type",
      "question",
      "keywords",
      "explanation",
      "options",
      "correctAnswer",
      "sampleAnswer",
      "codeSnippet",
      "sampleSolution",
      "language",
      "repositoryUrl",
      "archiveUrl",
      "archiveName",
      "archiveSize",
      "timeLimit",
      "isFavorite",
      "createdAt",
    )
    .include("exerciseQuestions", (e) =>
      e.select("id").include("exercise", (e) => e.select("id", "title")),
    )
    .first();

  if (!row) return null;

  return {
    id: row.id,
    type: row.type as QuestionType,
    question: row.question,
    isFavorite: row.isFavorite,
    exerciseCount: row.exerciseQuestions.length,
    createdAt: row.createdAt,
    exercises: row.exerciseQuestions.map((link) => link.exercise),
    data: toFlexibleQuestion(row),
  };
}
