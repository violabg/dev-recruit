import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/lib/db";
import { delegatesOf } from "@/tests/mocks/memory-db";
import {
  getFavoriteQuestions,
  getQuestionAdminDetail,
  getQuestionsPage,
} from "@/lib/data/questions";
import { CacheTags, entityTag } from "@/lib/utils/cache-utils";
import { cacheLife, cacheTag } from "next/cache";

/** What the mocked queries answer, and what they were asked */
const prisma = delegatesOf(db);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getFavoriteQuestions", () => {
  it("reads only favorite questions, most recent first", async () => {
    const favorites = [
      { id: "q1", isFavorite: true },
      { id: "q2", isFavorite: true },
    ];
    vi.mocked(prisma.question.findMany).mockResolvedValueOnce(
      favorites as any,
    );

    const result = await getFavoriteQuestions();

    expect(result).toEqual(favorites);
    expect(prisma.question.findMany).toHaveBeenCalledWith({
      where: { isFavorite: true },
      orderBy: { createdAt: "desc" },
    });
  });

  it("declares the QUESTIONS collection tag", async () => {
    vi.mocked(prisma.question.findMany).mockResolvedValueOnce([]);

    await getFavoriteQuestions();

    expect(vi.mocked(cacheTag)).toHaveBeenCalledWith(CacheTags.QUESTIONS);
  });
});

describe("getQuestionsPage", () => {
  const row = {
    id: "q1",
    type: "open_question",
    question: "Come progetteresti una coda?",
    isFavorite: true,
    createdAt: new Date("2026-11-01T09:00:00Z"),
    _count: { exerciseQuestions: 3 },
  };

  it("paginates the questions and maps the number of exercises", async () => {
    vi.mocked(prisma.question.findMany).mockResolvedValueOnce([row as any]);
    vi.mocked(prisma.question.count).mockResolvedValueOnce(25);

    const result = await getQuestionsPage({ page: 2, pageSize: 10 });

    expect(cacheLife).toHaveBeenCalledWith("hours");
    expect(cacheTag).toHaveBeenCalledWith(
      CacheTags.QUESTIONS,
      CacheTags.EXERCISES,
    );
    expect(prisma.question.findMany).toHaveBeenCalledWith({
      orderBy: { createdAt: "desc" },
      skip: 10,
      take: 10,
      select: {
        id: true,
        type: true,
        question: true,
        isFavorite: true,
        createdAt: true,
        _count: { select: { exerciseQuestions: true } },
      },
    });
    expect(result.questions).toEqual([
      {
        id: "q1",
        type: "open_question",
        question: "Come progetteresti una coda?",
        isFavorite: true,
        exerciseCount: 3,
        createdAt: row.createdAt,
      },
    ]);
    expect(result).toMatchObject({
      totalCount: 25,
      currentPage: 2,
      totalPages: 3,
      hasNextPage: true,
      hasPrevPage: true,
    });
  });

  it("searches the question text", async () => {
    vi.mocked(prisma.question.findMany).mockResolvedValueOnce([]);
    vi.mocked(prisma.question.count).mockResolvedValueOnce(0);

    const result = await getQuestionsPage({ search: "  cache  " });

    expect(prisma.question.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { question: { contains: "cache", mode: "insensitive" } },
      }),
    );
    expect(result).toMatchObject({
      totalCount: 0,
      currentPage: 1,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: false,
    });
  });
});

describe("getQuestionAdminDetail", () => {
  const row = {
    id: "q1",
    type: "multiple_choice",
    question: "Quale hook?",
    keywords: ["react"],
    explanation: null,
    options: ["useState", "useEffect", "useMemo", "useRef"],
    correctAnswer: 0,
    sampleAnswer: null,
    codeSnippet: null,
    sampleSolution: null,
    language: null,
    isFavorite: false,
    createdAt: new Date("2026-11-01T09:00:00Z"),
    exerciseQuestions: [
      { exercise: { id: "exercise-1", title: "Test React" } },
      { exercise: { id: "exercise-2", title: "Test JS" } },
    ],
  };

  it("returns the question with its exercises and the editor data", async () => {
    vi.mocked(prisma.question.findUnique).mockResolvedValueOnce(row as any);

    const result = await getQuestionAdminDetail("q1");

    expect(cacheLife).toHaveBeenCalledWith("hours");
    expect(cacheTag).toHaveBeenCalledWith(
      CacheTags.QUESTIONS,
      CacheTags.EXERCISES,
      entityTag.question("q1"),
    );
    expect(prisma.question.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "q1" } }),
    );
    expect(result).toMatchObject({
      id: "q1",
      exerciseCount: 2,
      exercises: [
        { id: "exercise-1", title: "Test React" },
        { id: "exercise-2", title: "Test JS" },
      ],
    });
    expect(result?.data).toEqual({
      dbId: "q1",
      type: "multiple_choice",
      question: "Quale hook?",
      keywords: ["react"],
      explanation: undefined,
      options: ["useState", "useEffect", "useMemo", "useRef"],
      correctAnswer: 0,
      sampleAnswer: undefined,
      codeSnippet: undefined,
      sampleSolution: undefined,
      language: undefined,
      isFavorite: false,
    });
  });

  it("returns null for a missing question", async () => {
    vi.mocked(prisma.question.findUnique).mockResolvedValueOnce(null);

    expect(await getQuestionAdminDetail("missing")).toBeNull();
  });
});
