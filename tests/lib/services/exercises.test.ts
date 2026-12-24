import { beforeEach, describe, expect, it, vi } from "vitest";

const tx = { exercise: { create: vi.fn() } };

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
    user: { findUnique: vi.fn() },
    exercise: { findUnique: vi.fn(), update: vi.fn() },
    positionPhase: { findUnique: vi.fn() },
    $transaction: vi.fn(),
  }),
}));

vi.mock("@/lib/services/exercise-questions", () => ({
  syncExerciseQuestions: vi.fn(),
}));

import { db } from "@/lib/db";
import { delegatesOf } from "@/tests/mocks/memory-db";
import type { Actor } from "@/lib/services/actor";
import { saveExercise, detachExerciseFromPhase } from "@/lib/services/exercises";
import { mockOpenQuestion } from "@/tests/mocks";

/** What the mocked queries answer, and what they were asked */
const prisma = delegatesOf(db);

const actor: Actor = { userId: "user-123", role: "user" };

const input = {
  title: "Esercizio React",
  timeLimit: 30,
  positionPhaseId: "phase-1",
  questions: [mockOpenQuestion()],
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(prisma.user.findUnique).mockResolvedValue({
    emailVerified: true,
    banned: false,
  } as never);
  vi.mocked(prisma.positionPhase.findUnique).mockResolvedValue({
    id: "phase-1",
    positionId: "pos-1",
  } as never);
  vi.mocked(prisma.exercise.findUnique).mockResolvedValue(null as never);
  vi.mocked(prisma.$transaction).mockImplementation((async (
    callback: (client: unknown) => unknown,
  ) => callback(tx)) as never);
  tx.exercise.create.mockResolvedValue({ id: "ex-new" });
});

describe("saveExercise: create on a phase", () => {
  it("creates the exercise of a phase that has none", async () => {
    const result = await saveExercise(actor, input as never);

    expect(result).toEqual({
      exerciseId: "ex-new",
      positionId: "pos-1",
      created: true,
    });
    expect(prisma.exercise.findUnique).toHaveBeenCalledWith({
      where: { positionPhaseId: "phase-1" },
      select: { id: true },
    });
  });

  it("refuses a second exercise on the same phase", async () => {
    vi.mocked(prisma.exercise.findUnique).mockResolvedValueOnce({
      id: "ex-old",
    } as never);

    await expect(saveExercise(actor, input as never)).rejects.toThrow(
      "Questa fase ha già un esercizio",
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("refuses a missing phase", async () => {
    vi.mocked(prisma.positionPhase.findUnique).mockResolvedValueOnce(null);

    await expect(saveExercise(actor, input as never)).rejects.toThrow(
      "Fase non trovata",
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe("detachExerciseFromPhase", () => {
  it("detaches the exercise from its phase and keeps it in the library", async () => {
    vi.mocked(prisma.exercise.findUnique).mockResolvedValueOnce({
      positionId: "pos-1",
      positionPhaseId: "phase-1",
    } as never);

    const result = await detachExerciseFromPhase(actor, "ex-1");

    expect(result).toEqual({ positionId: "pos-1", positionPhaseId: "phase-1" });
    expect(prisma.exercise.update).toHaveBeenCalledWith({
      where: { id: "ex-1" },
      data: { positionPhaseId: null },
    });
  });

  it("refuses a missing exercise", async () => {
    vi.mocked(prisma.exercise.findUnique).mockResolvedValueOnce(null as never);

    await expect(detachExerciseFromPhase(actor, "ex-1")).rejects.toThrow(
      "Esercizio non trovato o accesso negato.",
    );
    expect(prisma.exercise.update).not.toHaveBeenCalled();
  });

  it("refuses an exercise that belongs to no phase", async () => {
    vi.mocked(prisma.exercise.findUnique).mockResolvedValueOnce({
      positionId: "pos-1",
      positionPhaseId: null,
    } as never);

    await expect(detachExerciseFromPhase(actor, "ex-1")).rejects.toThrow(
      "L'esercizio non è collegato a una fase.",
    );
    expect(prisma.exercise.update).not.toHaveBeenCalled();
  });
});
