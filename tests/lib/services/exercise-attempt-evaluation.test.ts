import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  exerciseAttempt: { findUnique: vi.fn() },
}));
vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver(prismaMock),
}));

const generateStructured = vi.hoisted(() => vi.fn());
vi.mock("@/lib/services/ai/generate", () => ({ generateStructured }));

vi.mock("@/lib/services/ai/evaluation-prompts", () => ({
  ANSWER_EVALUATION_SYSTEM_PROMPT: "answer-system",
  buildAnswerEvaluationPrompt: vi.fn(() => "answer-prompt"),
}));

import {
  computeExerciseScore,
  evaluateExerciseAttemptAnswer,
  QUESTION_MAX_SCORE,
} from "@/lib/services/exercise-attempt-evaluation";
import { answerToText } from "@/lib/utils/exercise-answer";
import { mockOpenQuestion } from "@/tests/mocks";
import { UserError } from "@/lib/services/user-error";

const question = mockOpenQuestion({ dbId: "q1" });

const exerciseAttemptRow = (overrides: Record<string, unknown> = {}) => ({
  id: "ass-1",
  status: "completed",
  answers: { q1: "Risposta del candidato" },
  evaluation: null,
  exercise: {
    title: "Esercizio tecnico",
    exerciseQuestions: [
      {
        order: 0,
        question: {
          id: "q1",
          type: "open_question",
          question: question.question,
          keywords: question.keywords,
          explanation: null,
          options: [],
          correctAnswer: null,
          sampleAnswer: question.sampleAnswer ?? null,
          codeSnippet: null,
          sampleSolution: null,
          language: null,
          isFavorite: false,
        },
      },
    ],
  },
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.exerciseAttempt.findUnique.mockResolvedValue(exerciseAttemptRow());
});

describe("answerToText", () => {
  it("returns null for a missing answer", () => {
    expect(answerToText({ type: "open_question" }, undefined)).toBeNull();
    expect(answerToText({ type: "open_question" }, "")).toBeNull();
  });

  it("returns the index of a multiple choice answer as text", () => {
    expect(answerToText({ type: "multiple_choice" }, 2)).toBe("2");
  });

  it("reads the code of a code answer", () => {
    expect(answerToText({ type: "code_snippet" }, { code: "const a = 1;" })).toBe(
      "const a = 1;",
    );
    expect(answerToText({ type: "code_snippet" }, { code: "" })).toBeNull();
    expect(answerToText({ type: "code_snippet" }, "old string")).toBe(
      "old string",
    );
  });
});

describe("computeExerciseScore", () => {
  it("is a 0-100 percentage of the available points", () => {
    expect(computeExerciseScore([{ score: 10 }, { score: 5 }])).toBe(75);
    expect(computeExerciseScore([{ score: 0 }])).toBe(0);
    expect(computeExerciseScore([])).toBe(0);
    expect(QUESTION_MAX_SCORE).toBe(10);
  });
});

describe("evaluateExerciseAttemptAnswer", () => {
  it("refuses an unknown exercise attempt", async () => {
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue(null);
    await expect(evaluateExerciseAttemptAnswer("ass-1", "q1")).rejects.toThrow(
      "Esercizio non trovato",
    );
  });

  it("refuses a question outside the exercise", async () => {
    // The query asks only for the named question
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue(
      exerciseAttemptRow({ exercise: { exerciseQuestions: [] } }),
    );
    await expect(evaluateExerciseAttemptAnswer("ass-1", "other")).rejects.toThrow(
      "Domanda non trovata in questo esercizio",
    );
  });

  it("refuses an unanswered question", async () => {
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue(
      exerciseAttemptRow({ answers: {} }),
    );
    await expect(evaluateExerciseAttemptAnswer("ass-1", "q1")).rejects.toThrow(
      "Questa domanda non ha una risposta",
    );
  });

  it("refuses AI evaluation for a codebase question", async () => {
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue(
      exerciseAttemptRow({
        answers: { cb1: "anything" },
        exercise: {
          title: "Esercizio tecnico",
          exerciseQuestions: [
            {
              order: 0,
              question: {
                id: "cb1",
                type: "codebase",
                question: "Starter repo",
                keywords: ["TypeScript"],
                explanation: null,
                options: [],
                correctAnswer: null,
                sampleAnswer: null,
                codeSnippet: null,
                sampleSolution: null,
                language: null,
                repositoryUrl: "https://github.com/org/repo.git",
                archiveUrl: null,
                archiveName: null,
                archiveSize: null,
                timeLimit: 45,
                isFavorite: false,
              },
            },
          ],
        },
      }),
    );

    await expect(
      evaluateExerciseAttemptAnswer("ass-1", "cb1"),
    ).rejects.toThrow(
      "Le domande di tipo Codebase si valutano manualmente nei riscontri",
    );
  });

  it("scores the answer with the deterministic evaluator", async () => {
    generateStructured.mockResolvedValue({
      evaluation: "Buona",
      score: 8,
      strengths: [],
      weaknesses: [],
    });

    const result = await evaluateExerciseAttemptAnswer("ass-1", "q1");

    expect(result).toEqual({
      evaluation: "Buona",
      score: 8,
      strengths: [],
      weaknesses: [],
      maxScore: 10,
    });
    expect(generateStructured).toHaveBeenCalledWith(
      expect.objectContaining({
        task: "evaluation",
        system: "answer-system",
        prompt: "answer-prompt",
        temperature: 0,
        seed: 42,
      }),
    );
  });
});

describe("UserError messages", () => {
  it("uses UserError for expected failures", async () => {
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue(null);
    await expect(evaluateExerciseAttemptAnswer("missing", "q1")).rejects.toBeInstanceOf(
      UserError,
    );
  });
});
