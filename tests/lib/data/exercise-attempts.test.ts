import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  exerciseAttempt: { findUnique: vi.fn() },
}));

vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver(prismaMock),
}));

import { getExerciseAttemptByToken } from "@/lib/data/exercise-attempts";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getExerciseAttemptByToken", () => {
  it("returns null for an unknown token", async () => {
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue(null);
    expect(await getExerciseAttemptByToken("missing")).toBeNull();
  });

  it("reads the exercise attempt, its exercise and the live state of the session", async () => {
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue({
      id: "ass-1",
      status: "in_progress",
      startedAt: new Date("2026-11-18T10:00:00.000Z"),
      answers: { q1: 2 },
      phaseSession: { status: "in_progress" },
      candidate: { firstName: "Elena" },
      exercise: {
        title: "Esercizio tecnico",
        timeLimit: 30,
        exerciseQuestions: [
          {
            order: 0,
            question: {
              id: "q1",
              type: "multiple_choice",
              question: "Quale risposta?",
              keywords: [],
              explanation: null,
              options: ["A", "B"],
              correctAnswer: 1,
              sampleAnswer: null,
              codeSnippet: null,
              sampleSolution: null,
              language: null,
              isFavorite: false,
            },
          },
        ],
      },
    });

    const result = await getExerciseAttemptByToken("token-1");

    expect(result).toMatchObject({
      id: "ass-1",
      status: "in_progress",
      answers: { q1: 2 },
      sessionLive: true,
      exercise: { title: "Esercizio tecnico", timeLimit: 30 },
      candidate: { firstName: "Elena" },
    });
    expect(result?.exercise.questions).toHaveLength(1);
    expect(result?.exercise.questions[0]?.dbId).toBe("q1");
    expect(prismaMock.exerciseAttempt.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { token: "token-1" } }),
    );
  });

  it("marks the session as no longer live when it is not in progress", async () => {
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue({
      id: "ass-1",
      status: "completed",
      startedAt: null,
      answers: null,
      phaseSession: { status: "completed" },
      candidate: { firstName: "Elena" },
      exercise: { title: "Test", timeLimit: null, exerciseQuestions: [] },
    });

    const result = await getExerciseAttemptByToken("token-1");

    expect(result?.sessionLive).toBe(false);
    expect(result?.answers).toBeNull();
  });
});
