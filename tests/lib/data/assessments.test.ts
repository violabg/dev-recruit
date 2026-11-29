import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  assessment: { findUnique: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ default: prismaMock }));

import { getAssessmentByToken } from "@/lib/data/assessments";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getAssessmentByToken", () => {
  it("returns null for an unknown token", async () => {
    prismaMock.assessment.findUnique.mockResolvedValue(null);
    expect(await getAssessmentByToken("missing")).toBeNull();
  });

  it("reads the assessment, its test and the live state of the session", async () => {
    prismaMock.assessment.findUnique.mockResolvedValue({
      id: "ass-1",
      status: "in_progress",
      startedAt: new Date("2026-11-18T10:00:00.000Z"),
      answers: { q1: 2 },
      phaseSession: { status: "in_progress" },
      candidate: { firstName: "Elena" },
      quiz: {
        title: "Test tecnico",
        timeLimit: 30,
        quizQuestions: [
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

    const result = await getAssessmentByToken("token-1");

    expect(result).toMatchObject({
      id: "ass-1",
      status: "in_progress",
      answers: { q1: 2 },
      sessionLive: true,
      quiz: { title: "Test tecnico", timeLimit: 30 },
      candidate: { firstName: "Elena" },
    });
    expect(result?.quiz.questions).toHaveLength(1);
    expect(result?.quiz.questions[0]?.dbId).toBe("q1");
    expect(prismaMock.assessment.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { token: "token-1" } }),
    );
  });

  it("marks the session as no longer live when it is not in progress", async () => {
    prismaMock.assessment.findUnique.mockResolvedValue({
      id: "ass-1",
      status: "completed",
      startedAt: null,
      answers: null,
      phaseSession: { status: "completed" },
      candidate: { firstName: "Elena" },
      quiz: { title: "Test", timeLimit: null, quizQuestions: [] },
    });

    const result = await getAssessmentByToken("token-1");

    expect(result?.sessionLive).toBe(false);
    expect(result?.answers).toBeNull();
  });
});
