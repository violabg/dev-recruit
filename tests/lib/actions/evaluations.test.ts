import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  candidate: { findUniqueOrThrow: vi.fn(async () => ({ resumeUrl: "cv.pdf" })) },
  evaluation: { findFirst: vi.fn() },
  application: { findUnique: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ default: prismaMock }));

const services = vi.hoisted(() => ({
  assertAttemptConductor: vi.fn(),
  evaluateExerciseAttemptAnswer: vi.fn(),
  completeExerciseAttemptEvaluation: vi.fn(),
  recalculateAnswerEvaluations: vi.fn(),
}));
vi.mock("@/lib/services/exercise-attempt-evaluation", () => services);

const cache = vi.hoisted(() => ({
  invalidateEvaluationCache: vi.fn(),
  invalidateCandidateCache: vi.fn(),
}));
vi.mock("@/lib/utils/cache-utils", () => cache);

import {
  completeExerciseAttemptEvaluationAction,
  evaluateExerciseAttemptAnswerAction,
  recalculateAnswerEvaluationsAction,
  syncResumeEvaluationAction,
} from "@/lib/actions/evaluations";
import { requireUser } from "@/lib/auth-server";
import { UserError } from "@/lib/services/user-error";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue({ id: "user-1" } as never);
});

describe("evaluateExerciseAttemptAnswerAction", () => {
  it("is refused off the session's panel, before any AI call", async () => {
    services.assertAttemptConductor.mockRejectedValueOnce(
      new UserError("Solo gli intervistatori della sessione o un amministratore possono farlo"),
    );
    expect(await evaluateExerciseAttemptAnswerAction("ass-1", "q1")).toEqual({
      success: false,
      error: "Solo gli intervistatori della sessione o un amministratore possono farlo",
    });
    expect(services.assertAttemptConductor).toHaveBeenCalledWith(
      prismaMock,
      expect.objectContaining({ userId: "user-1" }),
      "ass-1",
    );
    expect(services.evaluateExerciseAttemptAnswer).not.toHaveBeenCalled();
  });

  it("returns the score of one answer", async () => {
    services.evaluateExerciseAttemptAnswer.mockResolvedValue({
      score: 8,
      strengths: [],
      weaknesses: [],
    });

    const result = await evaluateExerciseAttemptAnswerAction("ass-1", "q1");

    expect(result).toEqual({
      success: true,
      evaluation: { score: 8, strengths: [], weaknesses: [] },
    });
    expect(services.evaluateExerciseAttemptAnswer).toHaveBeenCalledWith("ass-1", "q1");
  });

  it("returns the refusal of the service", async () => {
    services.evaluateExerciseAttemptAnswer.mockRejectedValue(
      new UserError("Risposta non trovata"),
    );
    expect(await evaluateExerciseAttemptAnswerAction("ass-1", "q1")).toEqual({
      success: false,
      error: "Risposta non trovata",
    });
  });

  it("refuses an empty id before the service", async () => {
    const result = await evaluateExerciseAttemptAnswerAction("", "q1");
    expect(result.success).toBe(false);
    expect(services.evaluateExerciseAttemptAnswer).not.toHaveBeenCalled();
  });
});

describe("completeExerciseAttemptEvaluationAction", () => {
  it("completes the evaluation and expires its cache", async () => {
    services.completeExerciseAttemptEvaluation.mockResolvedValue({
      evaluationId: "eval-1",
      exerciseScore: 80,
    });

    const result = await completeExerciseAttemptEvaluationAction({
      exerciseAttemptId: "ass-1",
      questionEvaluations: {},
    });

    expect(result).toEqual({
      success: true,
      evaluationId: "eval-1",
      exerciseScore: 80,
    });
    expect(cache.invalidateEvaluationCache).toHaveBeenCalledWith({
      evaluationId: "eval-1",
      exerciseAttemptId: "ass-1",
    });
  });

  it("refuses invalid input", async () => {
    const result = await completeExerciseAttemptEvaluationAction({});
    expect(result.success).toBe(false);
    expect(services.completeExerciseAttemptEvaluation).not.toHaveBeenCalled();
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
      exerciseAttemptId: "ass-1",
      questionEvaluations: {},
    });

    expect(result).toEqual({ success: true, evaluationId: "eval-1" });
    expect(cache.invalidateEvaluationCache).toHaveBeenCalledWith({
      evaluationId: "eval-1",
      exerciseAttemptId: "ass-1",
    });
  });
});
