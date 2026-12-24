import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  candidate: { findUnique: vi.fn(async () => ({ resumeUrl: "cv.pdf" })) },
  evaluation: { findFirst: vi.fn() },
  application: { findUnique: vi.fn() },
}));
vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver(prismaMock),
}));

const services = vi.hoisted(() => ({
  proposeAnswerScore: vi.fn(),
}));
vi.mock("@/lib/services/exercise-attempt-evaluation", () => services);

const cache = vi.hoisted(() => ({
  invalidateEvaluationCache: vi.fn(),
  invalidateCandidateCache: vi.fn(),
  invalidateFeedbackDraft: vi.fn(),
}));
vi.mock("@/lib/utils/cache-utils", () => cache);

import {
  evaluateExerciseAttemptAnswerAction,
  syncResumeEvaluationAction,
} from "@/lib/actions/evaluations";
import { requireUser } from "@/lib/auth-server";
import { UserError } from "@/lib/services/user-error";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue({ id: "user-1" } as never);
});

describe("evaluateExerciseAttemptAnswerAction", () => {
  it("returns the score of one answer", async () => {
    const proposal = { score: 8, evaluation: "Buona", strengths: [], weaknesses: [] };
    services.proposeAnswerScore.mockResolvedValue(proposal);

    const result = await evaluateExerciseAttemptAnswerAction("ass-1", "q1");

    expect(result).toEqual({ success: true, proposal });
    expect(services.proposeAnswerScore).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "user-1" }),
      "ass-1",
      "q1",
    );
    expect(cache.invalidateFeedbackDraft).toHaveBeenCalled();
  });

  it("returns the refusal of the service", async () => {
    services.proposeAnswerScore.mockRejectedValue(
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
    expect(services.proposeAnswerScore).not.toHaveBeenCalled();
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
    });
  });

  it("returns a null evaluation when none is stored", async () => {
    prismaMock.evaluation.findFirst.mockResolvedValue(null);

    expect(
      await syncResumeEvaluationAction({
        candidateId: "cand-1",
        positionId: "pos-1",
      }),
    ).toEqual({ success: true, evaluation: null });
    expect(cache.invalidateCandidateCache).toHaveBeenCalledWith({
      candidateId: "cand-1",
    });
  });

  it("refuses invalid input", async () => {
    const result = await syncResumeEvaluationAction({ candidateId: "" });
    expect(result.success).toBe(false);
  });
});
