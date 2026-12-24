import { beforeEach, describe, expect, it, vi } from "vitest";

// Who may write is the access oracle's (access.oracle.test.ts): here every guard lets the call through
vi.mock("@/lib/services/access", () => ({
  assertAdmin: vi.fn(),
  assertOrganizer: vi.fn(),
  assertPhasePreparer: vi.fn(),
  assertExerciseEditor: vi.fn(),
  assertSessionMember: vi.fn(),
  assertConductor: vi.fn(),
}));

vi.mock("@/lib/utils/cache-utils", () => ({
  invalidateQuestionCache: vi.fn(),
  invalidateExerciseCache: vi.fn(),
}));

vi.mock("@/lib/services/logger", () => ({ logger: { error: vi.fn() } }));

import { deleteQuestionFromExerciseAction } from "@/lib/actions/questions";
import { requireUser } from "@/lib/auth-server";
import { db } from "@/lib/db";
import { delegatesOf } from "@/tests/mocks/memory-db";
import {
  invalidateQuestionCache,
  invalidateExerciseCache,
} from "@/lib/utils/cache-utils";

/** What the mocked queries answer, and what they were asked */
const prisma = delegatesOf(db);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue({ id: "user-123" } as any);
  vi.mocked(prisma.exercise.findUnique).mockResolvedValue({
    positionId: "pos-1",
    positionPhaseId: null,
  } as any);
  vi.mocked(prisma.question.findUnique).mockResolvedValue({
    id: "q1",
    isFavorite: false,
  } as any);
  vi.mocked(prisma.exerciseQuestion.findMany).mockResolvedValue([
    { exerciseId: "exercise-1" },
  ] as any);
  vi.mocked(prisma.question.delete).mockResolvedValue({ id: "q1" } as any);
  vi.mocked(prisma.exerciseQuestion.deleteMany).mockResolvedValue({
    count: 1,
  } as any);
});

describe("deleteQuestionFromExerciseAction", () => {
  it("deletes the question when it is not a favorite and no other exercise links it", async () => {
    const result = await deleteQuestionFromExerciseAction("exercise-1", "q1");

    expect(result).toEqual({
      success: true,
      wasDeleted: true,
      wasFavorite: false,
      wasLinkedElsewhere: false,
    });
    expect(prisma.question.delete).toHaveBeenCalledWith({
      where: { id: "q1" },
    });
    expect(prisma.exerciseQuestion.deleteMany).not.toHaveBeenCalled();
    expect(invalidateQuestionCache).toHaveBeenCalledWith({ questionId: "q1" });
    expect(invalidateExerciseCache).toHaveBeenCalledWith({ exerciseId: "exercise-1" });
  });

  it("removes only the link when the question is a favorite", async () => {
    vi.mocked(prisma.question.findUnique).mockResolvedValue({
      id: "q1",
      isFavorite: true,
    } as any);

    const result = await deleteQuestionFromExerciseAction("exercise-1", "q1");

    expect(result).toEqual({
      success: true,
      wasDeleted: false,
      wasFavorite: true,
      wasLinkedElsewhere: false,
    });
    expect(prisma.question.delete).not.toHaveBeenCalled();
    expect(prisma.exerciseQuestion.deleteMany).toHaveBeenCalledWith({
      where: { exerciseId: "exercise-1", questionId: "q1" },
    });
    expect(invalidateQuestionCache).not.toHaveBeenCalled();
    expect(invalidateExerciseCache).toHaveBeenCalledWith({ exerciseId: "exercise-1" });
  });

  it("removes only the link when another exercise still links the question", async () => {
    vi.mocked(prisma.exerciseQuestion.findMany).mockResolvedValue([
      { exerciseId: "exercise-1" },
      { exerciseId: "exercise-2" },
    ] as any);

    const result = await deleteQuestionFromExerciseAction("exercise-1", "q1");

    expect(result).toEqual({
      success: true,
      wasDeleted: false,
      wasFavorite: false,
      wasLinkedElsewhere: true,
    });
    expect(prisma.question.delete).not.toHaveBeenCalled();
    expect(prisma.exerciseQuestion.deleteMany).toHaveBeenCalledWith({
      where: { exerciseId: "exercise-1", questionId: "q1" },
    });
    expect(invalidateExerciseCache).toHaveBeenCalledWith({ exerciseId: "exercise-1" });
  });

  it("reports a missing question with a UserError message", async () => {
    vi.mocked(prisma.question.findUnique).mockResolvedValueOnce(null);

    const result = await deleteQuestionFromExerciseAction("exercise-1", "nope");

    expect(result).toEqual({ success: false, error: "Domanda non trovata" });
    expect(prisma.question.delete).not.toHaveBeenCalled();
    expect(prisma.exerciseQuestion.deleteMany).not.toHaveBeenCalled();
  });

  it("requires a signed-in user", async () => {
    vi.mocked(requireUser).mockRejectedValueOnce(new Error("UNAUTHENTICATED"));

    const result = await deleteQuestionFromExerciseAction("exercise-1", "q1");

    expect(result).toMatchObject({ success: false });
    expect(prisma.question.findUnique).not.toHaveBeenCalled();
  });
});
