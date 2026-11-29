import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  unstable_rethrow: vi.fn(),
}));

vi.mock("@/lib/services/position-phases", () => ({
  addPositionPhase: vi.fn(),
  updatePositionPhase: vi.fn(),
  removePositionPhase: vi.fn(),
  reorderPositionPhases: vi.fn(),
}));

vi.mock("@/lib/utils/cache-utils", () => ({
  invalidatePositionPhaseCache: vi.fn(),
}));

import {
  addPositionPhaseAction,
  removePositionPhaseAction,
  reorderPositionPhasesAction,
  updatePositionPhaseAction,
} from "@/lib/actions/position-phases";
import { requireUser } from "@/lib/auth-server";
import {
  addPositionPhase,
  removePositionPhase,
  reorderPositionPhases,
  updatePositionPhase,
} from "@/lib/services/position-phases";
import { UserError } from "@/lib/services/user-error";
import { invalidatePositionPhaseCache } from "@/lib/utils/cache-utils";

const values = { name: "Colloquio tecnico", type: "technical" as const };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue({ id: "user-123", role: "user" } as never);
  vi.mocked(addPositionPhase).mockResolvedValue({ phaseId: "phase-new" });
  vi.mocked(updatePositionPhase).mockResolvedValue({ positionId: "pos-1" });
  vi.mocked(removePositionPhase).mockResolvedValue({ positionId: "pos-1" });
  vi.mocked(reorderPositionPhases).mockResolvedValue(undefined);
});

describe("addPositionPhaseAction", () => {
  it("adds the phase and invalidates its position", async () => {
    const result = await addPositionPhaseAction("pos-1", values);

    expect(result).toEqual({ success: true, phaseId: "phase-new" });
    expect(requireUser).toHaveBeenCalledTimes(1);
    expect(addPositionPhase).toHaveBeenCalledWith(
      { userId: "user-123", role: "user" },
      "pos-1",
      values,
    );
    expect(invalidatePositionPhaseCache).toHaveBeenCalledWith(
      "pos-1",
      "phase-new",
    );
  });

  it("returns the schema message of an invalid name", async () => {
    const result = await addPositionPhaseAction("pos-1", {
      name: "A",
      type: "technical",
    });

    expect(result).toEqual({
      success: false,
      error: "Il nome della fase deve avere almeno 2 caratteri",
    });
    expect(addPositionPhase).not.toHaveBeenCalled();
    expect(invalidatePositionPhaseCache).not.toHaveBeenCalled();
  });

  it("returns the service refusal", async () => {
    vi.mocked(addPositionPhase).mockRejectedValueOnce(
      new UserError("Posizione non trovata"),
    );

    const result = await addPositionPhaseAction("nope", values);

    expect(result).toEqual({ success: false, error: "Posizione non trovata" });
    expect(invalidatePositionPhaseCache).not.toHaveBeenCalled();
  });

  it("requires a signed-in user", async () => {
    vi.mocked(requireUser).mockRejectedValueOnce(new Error("UNAUTHENTICATED"));

    const result = await addPositionPhaseAction("pos-1", values);

    expect(result).toEqual({
      success: false,
      error: "Sessione scaduta. Accedi di nuovo per continuare.",
    });
    expect(addPositionPhase).not.toHaveBeenCalled();
  });
});

describe("updatePositionPhaseAction", () => {
  it("updates the phase and invalidates its position", async () => {
    const result = await updatePositionPhaseAction("phase-1", values);

    expect(result).toEqual({ success: true });
    expect(updatePositionPhase).toHaveBeenCalledWith(
      { userId: "user-123", role: "user" },
      "phase-1",
      values,
    );
    expect(invalidatePositionPhaseCache).toHaveBeenCalledWith(
      "pos-1",
      "phase-1",
    );
  });

  it("returns the refusal of a missing phase", async () => {
    vi.mocked(updatePositionPhase).mockRejectedValueOnce(
      new UserError("Fase non trovata"),
    );

    const result = await updatePositionPhaseAction("nope", values);

    expect(result).toEqual({ success: false, error: "Fase non trovata" });
    expect(invalidatePositionPhaseCache).not.toHaveBeenCalled();
  });

  it("requires a signed-in user", async () => {
    vi.mocked(requireUser).mockRejectedValueOnce(new Error("UNAUTHENTICATED"));

    const result = await updatePositionPhaseAction("phase-1", values);

    expect(result).toEqual({
      success: false,
      error: "Sessione scaduta. Accedi di nuovo per continuare.",
    });
    expect(updatePositionPhase).not.toHaveBeenCalled();
  });
});

describe("removePositionPhaseAction", () => {
  it("removes the phase and expires its preparation and exercise", async () => {
    const result = await removePositionPhaseAction("phase-1");

    expect(result).toEqual({ success: true });
    expect(removePositionPhase).toHaveBeenCalledWith(
      { userId: "user-123", role: "user" },
      "phase-1",
    );
    expect(invalidatePositionPhaseCache).toHaveBeenCalledWith(
      "pos-1",
      "phase-1",
      { deleted: true },
    );
  });

  it("returns the refusal of a missing phase", async () => {
    vi.mocked(removePositionPhase).mockRejectedValueOnce(
      new UserError("Fase non trovata"),
    );

    const result = await removePositionPhaseAction("nope");

    expect(result).toEqual({ success: false, error: "Fase non trovata" });
    expect(invalidatePositionPhaseCache).not.toHaveBeenCalled();
  });

  it("requires a signed-in user", async () => {
    vi.mocked(requireUser).mockRejectedValueOnce(new Error("UNAUTHENTICATED"));

    const result = await removePositionPhaseAction("phase-1");

    expect(result).toEqual({
      success: false,
      error: "Sessione scaduta. Accedi di nuovo per continuare.",
    });
    expect(removePositionPhase).not.toHaveBeenCalled();
  });
});

describe("reorderPositionPhasesAction", () => {
  it("rewrites the order and invalidates the position", async () => {
    const result = await reorderPositionPhasesAction("pos-1", [
      "phase-b",
      "phase-a",
    ]);

    expect(result).toEqual({ success: true });
    expect(reorderPositionPhases).toHaveBeenCalledWith(
      { userId: "user-123", role: "user" },
      "pos-1",
      ["phase-b", "phase-a"],
    );
    expect(invalidatePositionPhaseCache).toHaveBeenCalledWith("pos-1");
  });

  it("returns the refusal of a wrong id list", async () => {
    vi.mocked(reorderPositionPhases).mockRejectedValueOnce(
      new UserError("Ordine delle fasi non valido"),
    );

    const result = await reorderPositionPhasesAction("pos-1", ["phase-a"]);

    expect(result).toEqual({
      success: false,
      error: "Ordine delle fasi non valido",
    });
    expect(invalidatePositionPhaseCache).not.toHaveBeenCalled();
  });

  it("requires a signed-in user", async () => {
    vi.mocked(requireUser).mockRejectedValueOnce(new Error("UNAUTHENTICATED"));

    const result = await reorderPositionPhasesAction("pos-1", ["phase-a"]);

    expect(result).toEqual({
      success: false,
      error: "Sessione scaduta. Accedi di nuovo per continuare.",
    });
    expect(reorderPositionPhases).not.toHaveBeenCalled();
  });
});
