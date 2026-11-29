import { beforeEach, describe, expect, it, vi } from "vitest";

const tx = { exercise: { create: vi.fn() } };

vi.mock("@/lib/prisma", () => ({
  default: {
    user: { findUnique: vi.fn() },
    exercise: { findUnique: vi.fn() },
    positionPhase: { findUnique: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/services/exercise-questions", () => ({
  syncExerciseQuestions: vi.fn(),
}));

import prisma from "@/lib/prisma";
import type { Actor } from "@/lib/services/actor";
import { saveExercise } from "@/lib/services/exercises";
import { mockOpenQuestion } from "@/tests/mocks";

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
