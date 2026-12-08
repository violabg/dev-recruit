import { beforeEach, describe, expect, it, vi } from "vitest";

const services = vi.hoisted(() => ({
  advanceApplicationPhase: vi.fn(),
  stopApplication: vi.fn(),
}));
vi.mock("@/lib/services/application-phases", () => services);

const cache = vi.hoisted(() => ({
  invalidateApplicationPhaseCache: vi.fn(),
  invalidateExerciseAttemptCache: vi.fn(),
  invalidateCandidateCache: vi.fn(),
  invalidateSessionCache: vi.fn(),
  invalidateApplicationProgress: vi.fn(),
}));
vi.mock("@/lib/utils/cache-utils", () => cache);

import {
  advanceApplicationPhaseAction,
  stopApplicationAction,
} from "@/lib/actions/application-phases";
import { requireUser } from "@/lib/auth-server";
import { UserError } from "@/lib/services/user-error";

const ref = {
  applicationId: "app-1",
  candidateId: "cand-1",
  positionId: "pos-1",
  applicationPhaseId: "ap-1",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue({ id: "user-owner" } as never);
});

describe("advanceApplicationPhaseAction", () => {
  it("advances and invalidates the phase and the candidate", async () => {
    services.advanceApplicationPhase.mockResolvedValue({
      ...ref,
      nextApplicationPhaseId: "ap-2",
      stage: "in_phases",
    });

    const result = await advanceApplicationPhaseAction({
      applicationPhaseId: "ap-1",
    });

    expect(result).toEqual({
      success: true,
      stage: "in_phases",
      nextApplicationPhaseId: "ap-2",
    });
    expect(cache.invalidateApplicationProgress).toHaveBeenCalledWith(
      expect.objectContaining({
        applicationId: "app-1",
        candidateId: "cand-1",
        positionId: "pos-1",
        applicationPhaseId: "ap-1",
        phaseIds: ["ap-1", "ap-2"],
      }),
    );
  });

  it("invalidates only the finished phase after the last one", async () => {
    services.advanceApplicationPhase.mockResolvedValue({
      ...ref,
      nextApplicationPhaseId: null,
      stage: "in_phases",
    });

    await advanceApplicationPhaseAction({ applicationPhaseId: "ap-1" });

    expect(cache.invalidateApplicationProgress).toHaveBeenCalledWith(
      expect.objectContaining({ phaseIds: ["ap-1"] }),
    );
  });

  it("returns the owner refusal", async () => {
    services.advanceApplicationPhase.mockRejectedValue(
      new UserError("Solo il responsabile della posizione può decidere"),
    );
    const result = await advanceApplicationPhaseAction({
      applicationPhaseId: "ap-1",
    });
    expect(result).toEqual({
      success: false,
      error: "Solo il responsabile della posizione può decidere",
    });
  });

  it("returns the missing-feedback refusal", async () => {
    services.advanceApplicationPhase.mockRejectedValue(
      new UserError("La fase non ha ancora tutti i riscontri"),
    );
    const result = await advanceApplicationPhaseAction({
      applicationPhaseId: "ap-1",
    });
    expect(result).toEqual({
      success: false,
      error: "La fase non ha ancora tutti i riscontri",
    });
    expect(cache.invalidateApplicationProgress).not.toHaveBeenCalled();
  });

  it("refuses an empty id before the service", async () => {
    const result = await advanceApplicationPhaseAction({
      applicationPhaseId: "",
    });
    expect(result.success).toBe(false);
    expect(services.advanceApplicationPhase).not.toHaveBeenCalled();
  });
});

describe("stopApplicationAction", () => {
  it("stops and invalidates phase, session, exercise attempt and candidate", async () => {
    services.stopApplication.mockResolvedValue({
      ...ref,
      applicationPhaseId: "ap-1",
    });

    const result = await stopApplicationAction({
      applicationId: "app-1",
      reasonId: "reason-1",
    });

    expect(result).toEqual({ success: true });
    expect(cache.invalidateApplicationProgress).toHaveBeenCalledWith(
      expect.objectContaining({
        applicationId: "app-1",
        candidateId: "cand-1",
        positionId: "pos-1",
        applicationPhaseId: "ap-1",
      }),
    );
    expect(cache.invalidateSessionCache).toHaveBeenCalledWith({
      applicationPhaseId: "ap-1",
      applicationId: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
    });
    expect(cache.invalidateExerciseAttemptCache).toHaveBeenCalled();
  });

  it("skips the session invalidation without a current phase", async () => {
    services.stopApplication.mockResolvedValue({
      ...ref,
      applicationPhaseId: null,
    });
    await stopApplicationAction({ applicationId: "app-1", reasonId: "reason-1" });
    expect(cache.invalidateSessionCache).not.toHaveBeenCalled();
  });

  it("requires a reason in the schema", async () => {
    const result = await stopApplicationAction({
      applicationId: "app-1",
      reasonId: "",
    });
    expect(result).toEqual({ success: false, error: "Scegli un motivo" });
    expect(services.stopApplication).not.toHaveBeenCalled();
  });
});
