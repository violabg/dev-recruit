import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  application: { findUnique: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ default: prismaMock }));

const services = vi.hoisted(() => ({
  triageApplication: vi.fn(),
  addApplicationToPosition: vi.fn(),
  addCandidatesToPosition: vi.fn(),
  updateApplicationPracticalInfo: vi.fn(),
  otherResponsibleNames: vi.fn(),
}));
vi.mock("@/lib/services/applications", () => services);

const cache = vi.hoisted(() => ({
  invalidateCandidateCache: vi.fn(),
  invalidateApplicationPhaseCache: vi.fn(),
}));
vi.mock("@/lib/utils/cache-utils", () => cache);

import {
  addApplicationToPositionAction,
  addCandidatesToPositionAction,
  triageApplicationAction,
  updateApplicationPracticalInfoAction,
} from "@/lib/actions/applications";
import { requireUser } from "@/lib/auth-server";
import { UserError } from "@/lib/services/user-error";

const ref = {
  applicationId: "app-1",
  candidateId: "cand-1",
  positionId: "pos-1",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue({ id: "user-owner" } as never);
  services.otherResponsibleNames.mockResolvedValue([]);
});

describe("triageApplicationAction", () => {
  it("enters the first phase and invalidates candidate and phase", async () => {
    services.triageApplication.mockResolvedValue({
      ...ref,
      stage: "in_phases",
      applicationPhaseId: "ap-1",
    });

    const result = await triageApplicationAction({
      applicationId: "app-1",
      outcome: "in_selection",
    });

    expect(result).toEqual({ success: true, stage: "in_phases" });
    expect(cache.invalidateCandidateCache).toHaveBeenCalledWith({
      candidateId: "cand-1",
      positionId: "pos-1",
      applicationId: "app-1",
    });
    expect(cache.invalidateApplicationPhaseCache).toHaveBeenCalledWith({
      applicationId: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
      applicationPhaseId: "ap-1",
    });
  });

  it("does not invalidate a phase when the application is rejected", async () => {
    services.triageApplication.mockResolvedValue({
      ...ref,
      stage: "rejected",
      applicationPhaseId: null,
    });
    await triageApplicationAction({
      applicationId: "app-1",
      outcome: "rejected",
      reasonId: "reason-1",
    });
    expect(cache.invalidateApplicationPhaseCache).not.toHaveBeenCalled();
  });

  it("returns the service refusal", async () => {
    services.triageApplication.mockRejectedValue(
      new UserError("Solo il responsabile della posizione può decidere"),
    );
    expect(
      await triageApplicationAction({
        applicationId: "app-1",
        outcome: "in_selection",
      }),
    ).toEqual({
      success: false,
      error: "Solo il responsabile della posizione può decidere",
    });
  });

  it("requires a reason for scartato", async () => {
    const result = await triageApplicationAction({
      applicationId: "app-1",
      outcome: "rejected",
    } as never);
    expect(result.success).toBe(false);
    expect(services.triageApplication).not.toHaveBeenCalled();
  });
});

describe("addApplicationToPositionAction", () => {
  it("creates the new application and invalidates both positions", async () => {
    services.addApplicationToPosition.mockResolvedValue({
      applicationId: "app-2",
      candidateId: "cand-1",
      positionId: "pos-2",
    });
    prismaMock.application.findUnique.mockResolvedValue({ positionId: "pos-1" });

    const result = await addApplicationToPositionAction({
      applicationId: "app-1",
      positionId: "pos-2",
    });

    expect(result).toEqual({
      success: true,
      applicationId: "app-2",
      responsibles: [],
    });
    expect(cache.invalidateCandidateCache).toHaveBeenCalledWith({
      candidateId: "cand-1",
      positionIds: ["pos-1", "pos-2"],
      applicationIds: ["app-1", "app-2"],
    });
  });

  it("names the responsible of a position the user does not own", async () => {
    services.addApplicationToPosition.mockResolvedValue({
      applicationId: "app-2",
      candidateId: "cand-1",
      positionId: "pos-2",
    });
    prismaMock.application.findUnique.mockResolvedValue({ positionId: "pos-1" });
    services.otherResponsibleNames.mockResolvedValue(["Anna Conti"]);

    const result = await addApplicationToPositionAction({
      applicationId: "app-1",
      positionId: "pos-2",
    });

    expect(services.otherResponsibleNames).toHaveBeenCalledWith(
      prismaMock,
      ["pos-2"],
      "user-owner",
    );
    expect(result).toEqual(
      expect.objectContaining({ responsibles: ["Anna Conti"] }),
    );
  });

  it("falls back to the target position when the source is gone", async () => {
    services.addApplicationToPosition.mockResolvedValue({
      applicationId: "app-2",
      candidateId: "cand-1",
      positionId: "pos-2",
    });
    prismaMock.application.findUnique.mockResolvedValue(null);

    await addApplicationToPositionAction({
      applicationId: "app-1",
      positionId: "pos-2",
    });

    expect(cache.invalidateCandidateCache).toHaveBeenCalledWith(
      expect.objectContaining({ positionIds: ["pos-2", "pos-2"] }),
    );
  });

  it("returns the closed-source refusal", async () => {
    services.addApplicationToPosition.mockRejectedValue(
      new UserError(
        "Si può aggiungere a un'altra posizione solo da una candidatura fermata o scartata",
      ),
    );
    const result = await addApplicationToPositionAction({
      applicationId: "app-1",
      positionId: "pos-2",
    });
    expect(result).toEqual({
      success: false,
      error:
        "Si può aggiungere a un'altra posizione solo da una candidatura fermata o scartata",
    });
  });
});

describe("addCandidatesToPositionAction", () => {
  it("refuses a position closed since the picker opened", async () => {
    prismaMock.$transaction.mockImplementation((fn) =>
      fn({ position: { findFirst: async () => null } }),
    );
    expect(await addCandidatesToPositionAction({
      positionId: "pos-1", candidateIds: ["c1"],
    })).toMatchObject({ success: false });
    expect(services.addCandidatesToPosition).not.toHaveBeenCalled();
  });

  it("counts the created and skipped candidates", async () => {
    prismaMock.$transaction.mockImplementation(
      (fn: (tx: unknown) => unknown) => fn({ position: { findFirst: async () => ({ id: "pos-1" }) } }),
    );
    services.addCandidatesToPosition.mockResolvedValue({
      created: [
        { applicationId: "app-1", candidateId: "c1", positionId: "pos-1" },
        { applicationId: "app-2", candidateId: "c2", positionId: "pos-1" },
      ],
      skipped: ["c3"],
    });

    const result = await addCandidatesToPositionAction({
      positionId: "pos-1",
      candidateIds: ["c1", "c2", "c3"],
    });

    expect(result).toEqual({
      success: true,
      created: 2,
      skipped: 1,
      responsibles: [],
    });
    expect(services.otherResponsibleNames).toHaveBeenCalledWith(
      prismaMock,
      ["pos-1"],
      "user-owner",
    );
    expect(cache.invalidateCandidateCache).toHaveBeenCalledTimes(2);
  });

  it("returns the service refusal of an unknown candidate", async () => {
    prismaMock.$transaction.mockImplementation(
      (fn: (tx: unknown) => unknown) => fn({ position: { findFirst: async () => ({ id: "pos-1" }) } }),
    );
    services.addCandidatesToPosition.mockRejectedValue(
      new UserError("Uno o più candidati selezionati non esistono"),
    );
    expect(
      await addCandidatesToPositionAction({
        positionId: "pos-1",
        candidateIds: ["c1"],
      }),
    ).toEqual({
      success: false,
      error: "Uno o più candidati selezionati non esistono",
    });
  });
});

describe("updateApplicationPracticalInfoAction", () => {
  it("saves the practical information and invalidates the candidate", async () => {
    services.updateApplicationPracticalInfo.mockResolvedValue(ref);

    const result = await updateApplicationPracticalInfoAction({
      applicationId: "app-1",
      practicalInfo: { expectedCompensation: 40000 },
    });

    expect(result).toEqual({ success: true });
    expect(cache.invalidateCandidateCache).toHaveBeenCalledWith(ref);
  });

  it("returns the validation message", async () => {
    const result = await updateApplicationPracticalInfoAction({
      applicationId: "app-1",
      practicalInfo: { expectedCompensation: -1 },
    });
    expect(result).toEqual({ success: false, error: "Valore non valido" });
    expect(services.updateApplicationPracticalInfo).not.toHaveBeenCalled();
  });
});
