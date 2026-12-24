import { beforeEach, describe, expect, it, vi } from "vitest";

const tx = {
  positionPhase: { update: vi.fn() },
};

// Who may write is the access oracle's (access.oracle.test.ts): here every guard lets the call through
vi.mock("@/lib/services/access", () => ({
  assertAdmin: vi.fn(),
  assertOrganizer: vi.fn(),
  assertPhasePreparer: vi.fn(),
  assertExerciseEditor: vi.fn(),
  assertSessionMember: vi.fn(),
  assertConductor: vi.fn(),
}));

vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver({
    positionPhase: {
      findFirst: vi.fn(),
      create: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      findMany: vi.fn(),
    },
    applicationPhase: { count: vi.fn(), findMany: vi.fn() },
    application: { count: vi.fn() },
    $transaction: vi.fn(),
  }),
}));

import { db } from "@/lib/db";
import { delegatesOf } from "@/tests/mocks/memory-db";
import type { Actor } from "@/lib/services/actor";
import {
  addPositionPhase,
  assertPhaseNotReached,
  removePositionPhase,
  reorderPositionPhases,
  updatePositionPhase,
} from "@/lib/services/position-phases";

/** What the mocked queries answer, and what they were asked */
const prisma = delegatesOf(db);

const actor: Actor = { userId: "user-123", role: "user" };

beforeEach(() => {
  vi.clearAllMocks();
  tx.positionPhase.update.mockReset();
  vi.mocked(prisma.positionPhase.create).mockResolvedValue({
    id: "phase-new",
  } as never);
  vi.mocked(prisma.positionPhase.findUnique).mockResolvedValue({
    positionId: "pos-1",
  } as never);
  vi.mocked(prisma.applicationPhase.count).mockResolvedValue(0 as never);
  vi.mocked(prisma.application.count).mockResolvedValue(0 as never);
  vi.mocked(prisma.applicationPhase.findMany).mockResolvedValue([] as never);
  vi.mocked(prisma.$transaction).mockImplementation((async (
    callback: (client: unknown) => unknown,
  ) => callback(tx)) as never);
});

describe("addPositionPhase", () => {
  it("refuses while an application waits for its final decision", async () => {
    vi.mocked(prisma.positionPhase.findFirst).mockResolvedValueOnce({
      id: "last",
      order: 2,
    } as never);
    vi.mocked(prisma.application.count).mockResolvedValueOnce(1 as never);

    await expect(
      addPositionPhase(actor, "pos-1", { name: "Extra", type: "technical" }),
    ).rejects.toThrow("Una candidatura aspetta la decisione finale");
    expect(prisma.application.count).toHaveBeenCalledWith({
      where: {
        stage: { notIn: ["hired", "engaged", "rejected"] },
        phases: { some: { positionPhaseId: "last", status: "advanced" } },
      },
    });
    expect(prisma.positionPhase.create).not.toHaveBeenCalled();
  });

  it("puts the new phase after the last one", async () => {
    vi.mocked(prisma.positionPhase.findFirst).mockResolvedValueOnce({
      id: "last",
      order: 2,
    } as never);

    const result = await addPositionPhase(actor, "pos-1", {
      name: "  Colloquio tecnico  ",
      type: "technical",
    });

    expect(result).toEqual({ phaseId: "phase-new" });
    expect(prisma.positionPhase.findFirst).toHaveBeenCalledWith({
      where: { positionId: "pos-1" },
      orderBy: { order: "desc" },
      select: { id: true, order: true },
    });
    expect(prisma.positionPhase.create).toHaveBeenCalledWith({
      data: {
        positionId: "pos-1",
        name: "Colloquio tecnico",
        type: "technical",
        order: 3,
      },
      select: { id: true },
    });
  });

  it("starts from order 0 when the position has no phases", async () => {
    vi.mocked(prisma.positionPhase.findFirst).mockResolvedValueOnce(null);

    await addPositionPhase(actor, "pos-1", {
      name: "Conoscitivo",
      type: "screening",
    });

    expect(prisma.positionPhase.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ order: 0 }) }),
    );
  });

  it("allows more phases than the template had", async () => {
    vi.mocked(prisma.positionPhase.findFirst).mockResolvedValueOnce({
      id: "phase-5",
      order: 4,
    } as never);

    await addPositionPhase(actor, "pos-1", { name: "Finale", type: "final" });

    expect(prisma.positionPhase.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ order: 5 }) }),
    );
  });

  it("refuses an invalid phase with the Italian message", async () => {
    await expect(
      addPositionPhase(actor, "pos-1", { name: "A", type: "technical" }),
    ).rejects.toThrow("Il nome della fase deve avere almeno 2 caratteri");
    expect(prisma.positionPhase.create).not.toHaveBeenCalled();
  });
});

describe("updatePositionPhase", () => {
  it("changes the name and the type of the phase", async () => {
    const result = await updatePositionPhase(actor, "phase-1", {
      name: "Colloquio finale",
      type: "final",
    });

    expect(result).toEqual({ positionId: "pos-1" });
    expect(prisma.positionPhase.update).toHaveBeenCalledWith({
      where: { id: "phase-1" },
      data: { name: "Colloquio finale", type: "final" },
    });
  });

  it("refuses a missing phase", async () => {
    vi.mocked(prisma.positionPhase.findUnique).mockResolvedValueOnce(null);

    await expect(
      updatePositionPhase(actor, "nope", { name: "Tecnico", type: "technical" }),
    ).rejects.toThrow("Fase non trovata");
    expect(prisma.positionPhase.update).not.toHaveBeenCalled();
  });
});

describe("removePositionPhase", () => {
  it("refuses a phase an application has already reached", async () => {
    vi.mocked(prisma.applicationPhase.count).mockResolvedValueOnce(1 as never);
    await expect(assertPhaseNotReached("phase-1")).rejects.toThrow(
      "La fase è già stata raggiunta da una candidatura e non si può togliere",
    );
  });

  it("passes when no application reached the phase", async () => {
    await expect(assertPhaseNotReached("phase-1")).resolves.toBeUndefined();
  });

  it("deletes the phase and returns its position", async () => {
    const result = await removePositionPhase(actor, "phase-1");

    expect(result).toEqual({ positionId: "pos-1" });
    expect(prisma.positionPhase.delete).toHaveBeenCalledWith({
      where: { id: "phase-1" },
    });
  });

  it("refuses a missing phase before deleting", async () => {
    vi.mocked(prisma.positionPhase.findUnique).mockResolvedValueOnce(null);

    await expect(removePositionPhase(actor, "nope")).rejects.toThrow(
      "Fase non trovata",
    );
    expect(prisma.positionPhase.delete).not.toHaveBeenCalled();
  });
});

describe("reorderPositionPhases", () => {
  beforeEach(() => {
    vi.mocked(prisma.positionPhase.findMany).mockResolvedValue([
      { id: "phase-a", applicationPhases: [] },
      { id: "phase-b", applicationPhases: [] },
      { id: "phase-c", applicationPhases: [] },
    ] as never);
  });

  it("refuses a list that is not exactly the phase ids", async () => {
    await expect(
      reorderPositionPhases(actor, "pos-1", ["phase-a", "phase-b"]),
    ).rejects.toThrow("Ordine delle fasi non valido");

    await expect(
      reorderPositionPhases(actor, "pos-1", ["phase-a", "phase-b", "phase-x"]),
    ).rejects.toThrow("Ordine delle fasi non valido");

    await expect(
      reorderPositionPhases(actor, "pos-1", [
        "phase-a",
        "phase-a",
        "phase-b",
      ]),
    ).rejects.toThrow("Ordine delle fasi non valido");

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(tx.positionPhase.update).not.toHaveBeenCalled();
  });

  it("rewrites the order from 1 in the given order", async () => {
    await reorderPositionPhases(actor, "pos-1", [
      "phase-c",
      "phase-a",
      "phase-b",
    ]);

    expect(prisma.positionPhase.findMany).toHaveBeenCalledWith({
      where: { positionId: "pos-1" },
      orderBy: { order: "asc" },
      select: { id: true, applicationPhases: { take: 1, select: { id: true } } },
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    // Temporary negative orders first, then the final ones from 1
    expect(tx.positionPhase.update).toHaveBeenNthCalledWith(1, {
      where: { id: "phase-c" },
      data: { order: -1 },
    });
    expect(tx.positionPhase.update).toHaveBeenNthCalledWith(2, {
      where: { id: "phase-a" },
      data: { order: -2 },
    });
    expect(tx.positionPhase.update).toHaveBeenNthCalledWith(3, {
      where: { id: "phase-b" },
      data: { order: -3 },
    });
    expect(tx.positionPhase.update).toHaveBeenNthCalledWith(4, {
      where: { id: "phase-c" },
      data: { order: 1 },
    });
    expect(tx.positionPhase.update).toHaveBeenNthCalledWith(5, {
      where: { id: "phase-a" },
      data: { order: 2 },
    });
    expect(tx.positionPhase.update).toHaveBeenNthCalledWith(6, {
      where: { id: "phase-b" },
      data: { order: 3 },
    });
  });

  describe("with phases already reached by an application", () => {
    const reachedPhases = (ids: string[]) =>
      vi.mocked(prisma.positionPhase.findMany).mockResolvedValue(
        ["phase-a", "phase-b", "phase-c"].map((id) => ({
          id,
          applicationPhases: ids.includes(id) ? [{ id: `ap-${id}` }] : [],
        })) as never,
      );

    it("refuses to move a reached phase", async () => {
      reachedPhases(["phase-a", "phase-b"]);

      await expect(
        reorderPositionPhases(actor, "pos-1", ["phase-b", "phase-a", "phase-c"]),
      ).rejects.toThrow(
        "Le fasi già raggiunte da una candidatura non si possono spostare",
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("refuses to put an unreached phase before a reached one", async () => {
      reachedPhases(["phase-a"]);

      await expect(
        reorderPositionPhases(actor, "pos-1", ["phase-c", "phase-a", "phase-b"]),
      ).rejects.toThrow(
        "Le fasi già raggiunte da una candidatura non si possono spostare",
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("lets the unreached phases move among themselves after the reached ones", async () => {
      reachedPhases(["phase-a"]);

      await reorderPositionPhases(actor, "pos-1", [
        "phase-a",
        "phase-c",
        "phase-b",
      ]);

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(tx.positionPhase.update).toHaveBeenCalledWith({
        where: { id: "phase-c" },
        data: { order: 2 },
      });
    });

    it("accepts the unchanged order", async () => {
      reachedPhases(["phase-a", "phase-b", "phase-c"]);

      await reorderPositionPhases(actor, "pos-1", [
        "phase-a",
        "phase-b",
        "phase-c",
      ]);

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });
  });
});
