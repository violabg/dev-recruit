import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver({
    positionPhase: { findUnique: vi.fn() },
    candidate: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  }),
}));

import { getPhasePreparation } from "@/lib/data/phase-preparations";
import { db } from "@/lib/db";
import { delegatesOf } from "@/tests/mocks/memory-db";
import { cacheLife, cacheTag } from "next/cache";

/** What the mocked queries answer, and what they were asked */
const prisma = delegatesOf(db);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getPhasePreparation", () => {
  it("returns the phase, its ordered items, the interviewers and the exercise", async () => {
    vi.mocked(prisma.positionPhase.findUnique).mockResolvedValueOnce({
      id: "ph1",
      positionId: "p1",
      name: "Tecnico",
      type: "technical",
      preparation: {
        version: 3,
        items: [
          {
            id: "i1",
            kind: "checklist",
            origin: "manual",
            text: "Verifica le referenze",
            order: 1,
          },
          {
            id: "i2",
            kind: "question",
            origin: "position",
            text: "Racconta un progetto",
            order: 2,
          },
        ],
        interviewers: [
          { userId: "u1", user: { name: "Mario Rossi" } },
          { userId: "u2", user: { name: "Anna Bianchi" } },
        ],
      },
      exercises: [{ id: "q1", title: "Esercizio tecnico" }],
    } as never);

    const preparation = await getPhasePreparation("ph1");

    expect(preparation).toEqual({
      positionPhaseId: "ph1",
      positionId: "p1",
      phaseName: "Tecnico",
      phaseType: "technical",
      version: 3,
      items: [
        {
          id: "i1",
          kind: "checklist",
          origin: "manual",
          text: "Verifica le referenze",
          order: 1,
        },
        {
          id: "i2",
          kind: "question",
          origin: "position",
          text: "Racconta un progetto",
          order: 2,
        },
      ],
      interviewers: [
        { userId: "u1", name: "Mario Rossi" },
        { userId: "u2", name: "Anna Bianchi" },
      ],
      exercise: { id: "q1", title: "Esercizio tecnico" },
    });
  });

  it("returns version 0 and empty lists for a phase with no saved preparation", async () => {
    vi.mocked(prisma.positionPhase.findUnique).mockResolvedValueOnce({
      id: "ph1",
      positionId: "p1",
      name: "Tecnico",
      type: "technical",
      preparation: null,
      exercises: [],
    } as never);

    const preparation = await getPhasePreparation("ph1");

    expect(preparation).toEqual({
      positionPhaseId: "ph1",
      positionId: "p1",
      phaseName: "Tecnico",
      phaseType: "technical",
      version: 0,
      items: [],
      interviewers: [],
      exercise: null,
    });
  });

  it("returns null for a phase that does not exist", async () => {
    vi.mocked(prisma.positionPhase.findUnique).mockResolvedValueOnce(null);

    expect(await getPhasePreparation("nope")).toBeNull();
  });

  it("reads the items in order and the first exercise", async () => {
    vi.mocked(prisma.positionPhase.findUnique).mockResolvedValueOnce(null);

    await getPhasePreparation("ph1");

    const query = vi.mocked(prisma.positionPhase.findUnique).mock.calls[0][0] as {
      select: Record<string, unknown>;
    };
    expect(query.select.preparation).toMatchObject({
      select: {
        items: { orderBy: { order: "asc" } },
        interviewers: { select: { userId: true, user: { select: { name: true } } } },
      },
    });
    expect(query.select.exercises).toEqual({
      take: 1,
      select: { id: true, title: true },
    });
  });

  it("tags the phase and its position", async () => {
    vi.mocked(prisma.positionPhase.findUnique).mockResolvedValueOnce({
      id: "ph1",
      positionId: "p1",
      name: "Tecnico",
      type: "technical",
      preparation: null,
      exercises: [],
    } as never);

    await getPhasePreparation("ph1");

    expect(cacheLife).toHaveBeenCalledWith("hours");
    expect(cacheTag).toHaveBeenCalledWith("position-phase-ph1");
    expect(cacheTag).toHaveBeenCalledWith("positions-p1");
  });

  it("reads no candidate table", async () => {
    vi.mocked(prisma.positionPhase.findUnique).mockResolvedValueOnce(null);

    await getPhasePreparation("ph1");

    expect(prisma.candidate.findMany).not.toHaveBeenCalled();
    expect(prisma.candidate.findFirst).not.toHaveBeenCalled();
  });
});
