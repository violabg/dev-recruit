import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  exerciseAttempt: { findUnique: vi.fn() },
  evaluation: {
    create: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
}));
vi.mock("@/lib/prisma", () => ({ default: prismaMock }));

const generateStructured = vi.hoisted(() => vi.fn());
vi.mock("@/lib/services/ai/generate", () => ({ generateStructured }));

vi.mock("@/lib/services/ai/evaluation-prompts", () => ({
  ANSWER_EVALUATION_SYSTEM_PROMPT: "answer-system",
  OVERALL_EVALUATION_SYSTEM_PROMPT: "overall-system",
  buildAnswerEvaluationPrompt: vi.fn(() => "answer-prompt"),
  buildOverallEvaluationPrompt: vi.fn(() => "overall-prompt"),
}));

import {
  answerToText,
  completeExerciseAttemptEvaluation,
  computeExerciseScore,
  evaluateExerciseAttemptAnswer,
  QUESTION_MAX_SCORE,
  recalculateAnswerEvaluations,
} from "@/lib/services/exercise-attempt-evaluation";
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
    await expect(evaluateExerciseAttemptAnswer("ass-1", "other")).rejects.toThrow(
      "Domanda non trovata in questo esercizio",
    );
  });

  it("refuses an unanswered question", async () => {
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue(
      exerciseAttemptRow({ answers: {} }),
    );
    await expect(evaluateExerciseAttemptAnswer("ass-1", "q1")).rejects.toThrow(
      "Il candidato non ha risposto a questa domanda",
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

describe("completeExerciseAttemptEvaluation", () => {
  const results = {
    q1: { score: 8, strengths: ["A"], weaknesses: [] },
  };

  it("refuses a exercise attempt that already has an evaluation", async () => {
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue(
      exerciseAttemptRow({ evaluation: { id: "eval-1" } }),
    );
    await expect(
      completeExerciseAttemptEvaluation({
        exerciseAttemptId: "ass-1",
        questionEvaluations: results,
        userId: "user-1",
      }),
    ).rejects.toThrow("Esiste già una valutazione per questo esercizio");
  });

  it("refuses a partial aggregate even when the submitted answer is valid", async () => {
    const row = exerciseAttemptRow();
    const first = row.exercise.exerciseQuestions[0];
    row.exercise.exerciseQuestions.push({ order: 1, question: { ...first.question, id: "q2" } });
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue({ ...row, answers: { q1: "A", q2: "B" } });
    await expect(completeExerciseAttemptEvaluation({
      exerciseAttemptId: "ass-1", questionEvaluations: results, userId: "user-1",
    })).rejects.toThrow("Valuta tutte le risposte");
    expect(generateStructured).not.toHaveBeenCalled();
  });

  it("refuses an empty evaluation", async () => {
    await expect(
      completeExerciseAttemptEvaluation({
        exerciseAttemptId: "ass-1",
        questionEvaluations: {},
        userId: "user-1",
      }),
    ).rejects.toThrow("Nessuna risposta valutata");
  });

  it("refuses questions that were not answered", async () => {
    await expect(
      completeExerciseAttemptEvaluation({
        exerciseAttemptId: "ass-1",
        questionEvaluations: { other: { score: 1, strengths: [], weaknesses: [] } },
        userId: "user-1",
      }),
    ).rejects.toThrow("La valutazione contiene domande non valide");
  });

  it("stores the overall evaluation with the computed exercise score", async () => {
    generateStructured.mockResolvedValue({
      evaluation: "Ottimo",
      strengths: ["A"],
      weaknesses: [],
      recommendation: "Avanti",
      fitScore: 80,
    });
    prismaMock.evaluation.create.mockResolvedValue({ id: "eval-1" });

    const result = await completeExerciseAttemptEvaluation({
      exerciseAttemptId: "ass-1",
      questionEvaluations: results,
      userId: "user-1",
    });

    expect(result).toMatchObject({ evaluationId: "eval-1", exerciseScore: 80 });
    expect(generateStructured).toHaveBeenCalledWith(
      expect.objectContaining({
        task: "overall_evaluation",
        temperature: 0,
        seed: 42,
      }),
    );
    expect(prismaMock.evaluation.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        title: "Esercizio tecnico",
        exerciseAttemptId: "ass-1",
        exerciseScore: 80,
        fitScore: 8,
        answerEvaluations: { q1: { score: 8, strengths: ["A"], weaknesses: [] } },
        createdBy: "user-1",
      }),
      select: { id: true },
    });
  });
});

describe("recalculateAnswerEvaluations", () => {
  it("refuses a exercise attempt without an evaluation", async () => {
    prismaMock.evaluation.findUnique.mockResolvedValue(null);
    await expect(
      recalculateAnswerEvaluations({
        exerciseAttemptId: "ass-1",
        questionEvaluations: { q1: { score: 8, strengths: [], weaknesses: [] } },
      }),
    ).rejects.toThrow("Valutazione non trovata");
  });

  it("refuses an empty detail", async () => {
    prismaMock.evaluation.findUnique.mockResolvedValue({ id: "eval-1" });
    await expect(
      recalculateAnswerEvaluations({ exerciseAttemptId: "ass-1", questionEvaluations: {} }),
    ).rejects.toThrow("Nessuna risposta valutata");
  });

  it("writes only the per-answer detail", async () => {
    prismaMock.evaluation.findUnique.mockResolvedValue({ id: "eval-1" });
    prismaMock.evaluation.update.mockResolvedValue({});

    const result = await recalculateAnswerEvaluations({
      exerciseAttemptId: "ass-1",
      questionEvaluations: { q1: { score: 8, strengths: ["A"], weaknesses: [] } },
    });

    expect(result).toEqual({
      evaluationId: "eval-1",
      answerEvaluations: { q1: { score: 8, strengths: ["A"], weaknesses: [] } },
    });
    expect(prismaMock.evaluation.update).toHaveBeenCalledWith({
      where: { id: "eval-1" },
      data: {
        answerEvaluations: { q1: { score: 8, strengths: ["A"], weaknesses: [] } },
      },
    });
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
