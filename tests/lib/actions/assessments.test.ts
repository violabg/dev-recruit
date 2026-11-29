import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  assessment: { findUnique: vi.fn(), update: vi.fn() },
  quiz: { findUnique: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ default: prismaMock }));

const assertTokenLive = vi.hoisted(() => vi.fn());
vi.mock("@/lib/services/session-tests", () => ({ assertTokenLive }));

const cache = vi.hoisted(() => ({ invalidateAssessmentCache: vi.fn() }));
vi.mock("@/lib/utils/cache-utils", () => cache);

import {
  closeExpiredAssessmentAction,
  completeAssessmentAction,
  startAssessmentAction,
  submitAnswerAction,
} from "@/lib/actions/assessments";
import { requireUser } from "@/lib/auth-server";
import { UserError } from "@/lib/services/user-error";

const live = {
  id: "ass-1",
  quizId: "quiz-1",
  status: "pending",
  startedAt: null,
  answers: {},
  timeLimit: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  assertTokenLive.mockResolvedValue(live);
  prismaMock.assessment.update.mockResolvedValue({});
  vi.mocked(requireUser).mockResolvedValue({ id: "user-1" } as never);
});

describe("startAssessmentAction", () => {
  it("marks a pending assessment as in progress", async () => {
    const result = await startAssessmentAction("token-1");

    expect(result.success).toBe(true);
    expect(prismaMock.assessment.update).toHaveBeenCalledWith({
      where: { id: "ass-1" },
      data: { status: "in_progress", startedAt: expect.any(Date) },
    });
    expect(cache.invalidateAssessmentCache).toHaveBeenCalledWith({
      assessmentId: "ass-1",
    });
  });

  it("returns the original start time of an already started test", async () => {
    const startedAt = new Date("2026-11-18T10:00:00.000Z");
    assertTokenLive.mockResolvedValue({
      ...live,
      status: "in_progress",
      startedAt,
    });

    const result = await startAssessmentAction("token-1");

    expect(result).toEqual({
      success: true,
      startedAt: startedAt.toISOString(),
    });
    expect(prismaMock.assessment.update).not.toHaveBeenCalled();
  });

  it("returns the refusal of an ended session", async () => {
    assertTokenLive.mockRejectedValue(new UserError("Il test non è più attivo"));
    expect(await startAssessmentAction("token-1")).toEqual({
      success: false,
      error: "Il test non è più attivo",
    });
  });
});

describe("submitAnswerAction", () => {
  it("refuses a question outside the test", async () => {
    prismaMock.quiz.findUnique.mockResolvedValue({
      quizQuestions: [{ questionId: "other" }],
    });

    const result = await submitAnswerAction("token-1", "q1", 1);

    expect(result).toEqual({
      success: false,
      error: "Domanda non valida per questo test",
    });
  });

  it("refuses answers on a completed test", async () => {
    assertTokenLive.mockResolvedValue({ ...live, status: "completed" });
    prismaMock.quiz.findUnique.mockResolvedValue({
      quizQuestions: [{ questionId: "q1" }],
    });

    expect(await submitAnswerAction("token-1", "q1", 1)).toEqual({
      success: false,
      error: "Il test è già concluso",
    });
  });

  it("closes an expired test and refuses the answer", async () => {
    assertTokenLive.mockResolvedValue({
      ...live,
      status: "in_progress",
      startedAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
      timeLimit: 30,
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      quizQuestions: [{ questionId: "q1" }],
    });

    expect(await submitAnswerAction("token-1", "q1", 1)).toEqual({
      success: false,
      error: "Il tempo a disposizione è scaduto",
    });
    expect(prismaMock.assessment.update).toHaveBeenCalledWith({
      where: { id: "ass-1" },
      data: { status: "completed", completedAt: expect.any(Date) },
    });
  });

  it("stores the answer in the assessment", async () => {
    assertTokenLive.mockResolvedValue({
      ...live,
      status: "in_progress",
      startedAt: new Date(),
      answers: { q0: 3 },
    });
    prismaMock.quiz.findUnique.mockResolvedValue({
      quizQuestions: [{ questionId: "q1" }],
    });

    const result = await submitAnswerAction("token-1", "q1", 1);

    expect(result).toEqual({ success: true });
    expect(prismaMock.assessment.update).toHaveBeenCalledWith({
      where: { id: "ass-1" },
      data: { answers: { q0: 3, q1: 1 } },
    });
  });

  it("refuses an invalid answer payload", async () => {
    const result = await submitAnswerAction("", "q1", 1);
    expect(result.success).toBe(false);
    expect(assertTokenLive).not.toHaveBeenCalled();
  });
});

describe("completeAssessmentAction", () => {
  it("closes an open test", async () => {
    await completeAssessmentAction("token-1");
    expect(prismaMock.assessment.update).toHaveBeenCalledWith({
      where: { id: "ass-1" },
      data: { status: "completed", completedAt: expect.any(Date) },
    });
  });

  it("does not reopen a completed or cancelled test", async () => {
    for (const status of ["completed", "cancelled"]) {
      assertTokenLive.mockResolvedValue({ ...live, status });
      await completeAssessmentAction("token-1");
      expect(prismaMock.assessment.update).not.toHaveBeenCalled();
    }
  });
});

describe("closeExpiredAssessmentAction", () => {
  it("requires a signed-in user", async () => {
    vi.mocked(requireUser).mockRejectedValue(
      new Error("UNAUTHENTICATED"),
    );
    const result = await closeExpiredAssessmentAction("ass-1");
    expect(result).toEqual({
      success: false,
      error: "Sessione scaduta. Accedi di nuovo per continuare.",
    });
  });

  it("refuses an unknown assessment", async () => {
    prismaMock.assessment.findUnique.mockResolvedValue(null);
    expect(await closeExpiredAssessmentAction("ass-1")).toEqual({
      success: false,
      error: "Test non trovato",
    });
  });

  it("closes an expired assessment", async () => {
    prismaMock.assessment.findUnique.mockResolvedValue({
      id: "ass-1",
      status: "in_progress",
      startedAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
      quiz: { timeLimit: 30 },
    });

    expect(await closeExpiredAssessmentAction("ass-1")).toEqual({
      success: true,
      closed: true,
    });
    expect(prismaMock.assessment.update).toHaveBeenCalledWith({
      where: { id: "ass-1" },
      data: { status: "completed", completedAt: expect.any(Date) },
    });
  });

  it("leaves a test within its time limit open", async () => {
    prismaMock.assessment.findUnique.mockResolvedValue({
      id: "ass-1",
      status: "in_progress",
      startedAt: new Date(),
      quiz: { timeLimit: 30 },
    });

    expect(await closeExpiredAssessmentAction("ass-1")).toEqual({
      success: true,
      closed: false,
    });
    expect(prismaMock.assessment.update).not.toHaveBeenCalled();
  });
});
