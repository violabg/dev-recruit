import { beforeEach, describe, expect, it, vi } from "vitest";

const tx = {
  phasePreparation: { upsert: vi.fn() },
  phasePreparationItem: { deleteMany: vi.fn(), createMany: vi.fn() },
  phasePreparationInterviewer: { deleteMany: vi.fn(), createMany: vi.fn() },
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

vi.mock("@/lib/prisma", () => ({
  default: {
    positionPhase: { findUnique: vi.fn() },
    phasePreparation: { findUnique: vi.fn() },
    user: { findMany: vi.fn() },
    candidate: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

import prisma from "@/lib/prisma";
import type { Actor } from "@/lib/services/actor";
import { savePhasePreparation } from "@/lib/services/phase-preparations";

const actor: Actor = { userId: "user-123", role: "user" };

const values = {
  positionPhaseId: "phase-1",
  version: 0,
  items: [
    {
      kind: "checklist" as const,
      text: "Verifica le referenze",
      origin: "manual" as const,
    },
    {
      kind: "question" as const,
      text: "Racconta un progetto difficile",
      origin: "position" as const,
    },
  ],
  interviewerIds: ["user-1", "user-2"],
};

beforeEach(() => {
  vi.clearAllMocks();
  tx.phasePreparation.upsert.mockReset();
  tx.phasePreparationItem.deleteMany.mockReset();
  tx.phasePreparationItem.createMany.mockReset();
  tx.phasePreparationInterviewer.deleteMany.mockReset();
  tx.phasePreparationInterviewer.createMany.mockReset();

  vi.mocked(prisma.positionPhase.findUnique).mockResolvedValue({
    positionId: "pos-1",
  } as never);
  vi.mocked(prisma.phasePreparation.findUnique).mockResolvedValue({
    version: 0,
    interviewers: [],
  } as never);
  vi.mocked(prisma.user.findMany).mockResolvedValue([
    { id: "user-1", banned: false, actor: "interviewer" },
    { id: "user-2", banned: false, actor: "interviewer" },
  ] as never);
  tx.phasePreparation.upsert.mockResolvedValue({ id: "prep-1" });
  vi.mocked(prisma.$transaction).mockImplementation((async (
    callback: (client: unknown) => unknown,
  ) => callback(tx)) as never);
});

describe("savePhasePreparation", () => {
  it("replaces items and interviewers in one transaction and increments the version", async () => {
    const result = await savePhasePreparation(actor, values);

    expect(result).toEqual({ version: 1, positionId: "pos-1" });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.phasePreparation.upsert).toHaveBeenCalledWith({
      where: { positionPhaseId: "phase-1" },
      create: { positionPhaseId: "phase-1", version: 1 },
      update: { version: 1 },
      select: { id: true },
    });
    expect(tx.phasePreparationItem.deleteMany).toHaveBeenCalledWith({
      where: { preparationId: "prep-1" },
    });
    expect(tx.phasePreparationInterviewer.deleteMany).toHaveBeenCalledWith({
      where: { preparationId: "prep-1" },
    });
    expect(tx.phasePreparationItem.createMany).toHaveBeenCalledWith({
      data: [
        {
          preparationId: "prep-1",
          kind: "checklist",
          text: "Verifica le referenze",
          origin: "manual",
          order: 1,
        },
        {
          preparationId: "prep-1",
          kind: "question",
          text: "Racconta un progetto difficile",
          origin: "position",
          order: 2,
        },
      ],
    });
    expect(tx.phasePreparationInterviewer.createMany).toHaveBeenCalledWith({
      data: [
        { preparationId: "prep-1", userId: "user-1" },
        { preparationId: "prep-1", userId: "user-2" },
      ],
    });
  });

  it("increments the stored version", async () => {
    vi.mocked(prisma.phasePreparation.findUnique).mockResolvedValueOnce({
      version: 2,
    interviewers: [],
    } as never);

    const result = await savePhasePreparation(actor, { ...values, version: 2 });

    expect(result.version).toBe(3);
    expect(tx.phasePreparation.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ version: 3 }),
        update: { version: 3 },
      }),
    );
  });

  it("refuses a stale version with the Italian message", async () => {
    vi.mocked(prisma.phasePreparation.findUnique).mockResolvedValueOnce({
      version: 2,
    interviewers: [],
    } as never);

    await expect(savePhasePreparation(actor, values)).rejects.toThrow(
      "La preparazione è stata modificata da un altro utente. Ricarica la pagina.",
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("refuses a banned interviewer", async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValueOnce([
      { id: "user-1", banned: true, actor: "interviewer" },
      { id: "user-2", banned: false, actor: "interviewer" },
    ] as never);

    await expect(savePhasePreparation(actor, values)).rejects.toThrow(
      "Intervistatore non valido",
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("accepts a Responsabile or an Amministratore as interviewer", async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValueOnce([
      { id: "user-1", banned: false },
      { id: "user-2", banned: false },
    ] as never);

    await expect(savePhasePreparation(actor, values)).resolves.toBeDefined();
  });

  it("refuses an interviewer id that does not exist", async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValueOnce([
      { id: "user-1", banned: false, actor: "interviewer" },
    ] as never);

    await expect(savePhasePreparation(actor, values)).rejects.toThrow(
      "Intervistatore non valido",
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("skips the user read without predefined interviewers", async () => {
    await savePhasePreparation(actor, { ...values, interviewerIds: [] });

    expect(prisma.user.findMany).not.toHaveBeenCalled();
    expect(tx.phasePreparationInterviewer.createMany).not.toHaveBeenCalled();
  });

  it("writes no candidate data", async () => {
    await savePhasePreparation(actor, values);

    expect(prisma.candidate.findMany).not.toHaveBeenCalled();
    expect(prisma.candidate.findFirst).not.toHaveBeenCalled();
    expect(prisma.candidate.create).not.toHaveBeenCalled();
    expect(prisma.candidate.update).not.toHaveBeenCalled();
    expect(prisma.candidate.delete).not.toHaveBeenCalled();
  });

  it("refuses a phase that does not exist", async () => {
    vi.mocked(prisma.positionPhase.findUnique).mockResolvedValueOnce(null);

    await expect(savePhasePreparation(actor, values)).rejects.toThrow(
      "Fase non trovata",
    );
    expect(prisma.phasePreparation.findUnique).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("refuses an item shorter than 3 characters with the Italian message", async () => {
    await expect(
      savePhasePreparation(actor, {
        ...values,
        items: [
          { kind: "checklist", text: "ab", origin: "manual" },
        ],
      }),
    ).rejects.toThrow("Ogni voce deve avere almeno 3 caratteri");
    expect(prisma.positionPhase.findUnique).not.toHaveBeenCalled();
  });
});
