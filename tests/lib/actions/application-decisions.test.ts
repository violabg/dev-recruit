import { beforeEach, describe, expect, it, vi } from "vitest";

const recordFinalDecision = vi.hoisted(() => vi.fn());
vi.mock("@/lib/services/application-decisions", () => ({ recordFinalDecision }));

const cache = vi.hoisted(() => ({
  invalidateApplicationPhaseCache: vi.fn(),
  invalidateCandidateCache: vi.fn(),
}));
vi.mock("@/lib/utils/cache-utils", () => cache);

import { recordApplicationDecisionAction } from "@/lib/actions/application-decisions";
import { requireUser } from "@/lib/auth-server";
import { UserError } from "@/lib/services/user-error";

const ref = {
  applicationId: "app-1",
  candidateId: "cand-1",
  positionId: "pos-1",
  stage: "hired" as const,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue({ id: "user-owner" } as never);
});

describe("recordApplicationDecisionAction", () => {
  it("records the decision and invalidates phase and candidate", async () => {
    recordFinalDecision.mockResolvedValue(ref);

    const result = await recordApplicationDecisionAction({
      applicationId: "app-1",
      outcome: "hired",
      salary: 42000,
      contractType: "Tempo indeterminato",
    });

    expect(result).toEqual({ success: true, stage: "hired" });
    expect(cache.invalidateApplicationPhaseCache).toHaveBeenCalledWith({
      applicationId: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
    });
    expect(cache.invalidateCandidateCache).toHaveBeenCalledWith({
      candidateId: "cand-1",
      positionId: "pos-1",
      applicationId: "app-1",
    });
  });

  it("returns the already-decided refusal", async () => {
    recordFinalDecision.mockRejectedValue(
      new UserError("Decisione già registrata: correggila dall'area admin"),
    );
    expect(
      await recordApplicationDecisionAction({
        applicationId: "app-1",
        outcome: "hired",
        salary: 42000,
        contractType: "Tempo indeterminato",
      }),
    ).toEqual({
      success: false,
      error: "Decisione già registrata: correggila dall'area admin",
    });
  });

  it("returns the incomplete-phases refusal", async () => {
    recordFinalDecision.mockRejectedValue(
      new UserError("La candidatura non ha concluso tutte le fasi"),
    );
    expect(
      await recordApplicationDecisionAction({
        applicationId: "app-1",
        outcome: "engaged",
        dailyRate: 450,
        durationMonths: 6,
      }),
    ).toEqual({
      success: false,
      error: "La candidatura non ha concluso tutte le fasi",
    });
    expect(cache.invalidateCandidateCache).not.toHaveBeenCalled();
  });

  it("requires a reason for a refused decision", async () => {
    const result = await recordApplicationDecisionAction({
      applicationId: "app-1",
      outcome: "rejected",
    });
    expect(result.success).toBe(false);
    expect(recordFinalDecision).not.toHaveBeenCalled();
  });
});
