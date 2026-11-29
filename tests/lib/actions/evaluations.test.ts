import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  evaluation: { findFirst: vi.fn() },
  application: { findUnique: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ default: prismaMock }));

const services = vi.hoisted(() => ({
  evaluateAssessmentAnswer: vi.fn(),
  completeAssessmentEvaluation: vi.fn(),
  recalculateAnswerEvaluations: vi.fn(),
}));
vi.mock("@/lib/services/assessment-evaluation", () => services);

const cache = vi.hoisted(() => ({
  invalidateEvaluationCache: vi.fn(),
  invalidateCandidateCache: vi.fn(),
}));
vi.mock("@/lib/utils/cache-utils", () => cache);

import {
  completeAssessmentEvaluationAction,
  evaluateAssessmentAnswerAction,
  recalculateAnswerEvaluationsAction,
  syncResumeEvaluationAction,
} from "@/lib/actions/evaluations";
import { requireUser } from "@/lib/auth-server";
import { UserError } from "@/lib/services/user-error";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue({ id: "user-1" } as never);
});

describe("evaluateAssessmentAnswerAction", () => {
  it("returns the score of one answer", async () => {
    services.evaluateAssessmentAnswer.mockResolvedValue({
      score: 8,
      strengths: [],
      weaknesses: [],
    });

    const result = await evaluateAssessmentAnswerAction("ass-1", "q1");

    expect(result).toEqual({
      success: true,
      evaluation: { score: 8, strengths: [], weaknesses: [] },
    });
    expect(services.evaluateAssessmentAnswer).toHaveBeenCalledWith("ass-1", "q1");
  });

  it("returns the refusal of the service", async () => {
    services.evaluateAssessmentAnswer.mockRejectedValue(
      new UserError("Risposta non trovata"),
    );
    expect(await evaluateAssessmentAnswerAction("ass-1", "q1")).toEqual({
      success: false,
      error: "Risposta non trovata",
    });
  });

  it("refuses an empty id before the service", async () => {
    const result = await evaluateAssessmentAnswerAction("", "q1");
    expect(result.success).toBe(false);
    expect(services.evaluateAssessmentAnswer).not.toHaveBeenCalled();
  });
});

describe("completeAssessmentEvaluationAction", () => {
  it("completes the evaluation and expires its cache", async () => {
    services.completeAssessmentEvaluation.mockResolvedValue({
      evaluationId: "eval-1",
      quizScore: 80,
    });

    const result = await completeAssessmentEvaluationAction({
      assessmentId: "ass-1",
      questionEvaluations: {},
    });

    expect(result).toEqual({
      success: true,
      evaluationId: "eval-1",
      quizScore: 80,
    });
    expect(cache.invalidateEvaluationCache).toHaveBeenCalledWith({
      evaluationId: "eval-1",
      assessmentId: "ass-1",
    });
  });

  it("refuses invalid input", async () => {
    const result = await completeAssessmentEvaluationAction({});
    expect(result.success).toBe(false);
    expect(services.completeAssessmentEvaluation).not.toHaveBeenCalled();
  });
});

describe("syncResumeEvaluationAction", () => {
  it("returns the stored CV evaluation and invalidates the caches", async () => {
    prismaMock.evaluation.findFirst.mockResolvedValue({
      id: "eval-1",
      fitScore: 75,
      strengths: ["Forza"],
      weaknesses: [],
      evaluation: "Valutazione",
    });
    prismaMock.application.findUnique.mockResolvedValue({ id: "app-1" });

    const result = await syncResumeEvaluationAction({
      candidateId: "cand-1",
      positionId: "pos-1",
    });

    expect(result).toMatchObject({ success: true, evaluation: { id: "eval-1" } });
    expect(cache.invalidateEvaluationCache).toHaveBeenCalledWith({
      candidateId: "cand-1",
    });
    expect(cache.invalidateCandidateCache).toHaveBeenCalledWith({
      candidateId: "cand-1",
      positionId: "pos-1",
      applicationId: "app-1",
    });
  });

  it("returns a null evaluation without an application", async () => {
    prismaMock.evaluation.findFirst.mockResolvedValue(null);
    prismaMock.application.findUnique.mockResolvedValue(null);

    expect(
      await syncResumeEvaluationAction({
        candidateId: "cand-1",
        positionId: "pos-1",
      }),
    ).toEqual({ success: true, evaluation: null });
    expect(cache.invalidateCandidateCache).toHaveBeenCalledWith({
      candidateId: "cand-1",
      positionId: "pos-1",
      applicationId: undefined,
    });
  });

  it("refuses invalid input", async () => {
    const result = await syncResumeEvaluationAction({ candidateId: "" });
    expect(result.success).toBe(false);
  });
});

describe("recalculateAnswerEvaluationsAction", () => {
  it("stores the per-answer detail and expires the evaluation", async () => {
    services.recalculateAnswerEvaluations.mockResolvedValue({
      evaluationId: "eval-1",
    });

    const result = await recalculateAnswerEvaluationsAction({
      assessmentId: "ass-1",
      questionEvaluations: {},
    });

    expect(result).toEqual({ success: true, evaluationId: "eval-1" });
    expect(cache.invalidateEvaluationCache).toHaveBeenCalledWith({
      evaluationId: "eval-1",
      assessmentId: "ass-1",
    });
  });
});
