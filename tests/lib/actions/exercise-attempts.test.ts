import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  exerciseAttempt: { findUnique: vi.fn(), update: vi.fn() },
  exercise: { findUnique: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ default: prismaMock }));

const assertTokenLive = vi.hoisted(() => vi.fn());
vi.mock("@/lib/services/session-exercises", () => ({ assertTokenLive }));

const cache = vi.hoisted(() => ({ invalidateExerciseAttemptCache: vi.fn() }));
vi.mock("@/lib/utils/cache-utils", () => cache);

import {
  closeExpiredExerciseAttemptAction,
  completeExerciseAttemptAction,
  startCodebaseStepAction,
  startExerciseAttemptAction,
  submitAnswerAction,
} from "@/lib/actions/exercise-attempts";
import { requireUser } from "@/lib/auth-server";
import { UserError } from "@/lib/services/user-error";

const live = {
  id: "ass-1",
  exerciseId: "exercise-1",
  status: "pending",
  startedAt: null,
  codebaseStartedAt: null,
  answers: {},
  timeLimit: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  assertTokenLive.mockResolvedValue(live);
  prismaMock.exerciseAttempt.update.mockResolvedValue({});
  vi.mocked(requireUser).mockResolvedValue({ id: "user-1" } as never);
});

describe("startExerciseAttemptAction", () => {
  it("marks a pending exercise attempt as in progress", async () => {
    const result = await startExerciseAttemptAction("token-1");

    expect(result.success).toBe(true);
    expect(prismaMock.exerciseAttempt.update).toHaveBeenCalledWith({
      where: { id: "ass-1" },
      data: { status: "in_progress", startedAt: expect.any(Date) },
    });
    expect(cache.invalidateExerciseAttemptCache).toHaveBeenCalledWith({
      exerciseAttemptId: "ass-1",
    });
  });

  it("returns the original start time of an already started exercise attempt", async () => {
    const startedAt = new Date("2026-11-18T10:00:00.000Z");
    assertTokenLive.mockResolvedValue({
      ...live,
      status: "in_progress",
      startedAt,
    });

    const result = await startExerciseAttemptAction("token-1");

    expect(result).toEqual({
      success: true,
      startedAt: startedAt.toISOString(),
      codebaseStartedAt: null,
    });
    expect(prismaMock.exerciseAttempt.update).not.toHaveBeenCalled();
  });

  it("starts codebaseStartedAt immediately for a codebase-only exercise", async () => {
    prismaMock.exercise.findUnique.mockResolvedValue({
      exerciseQuestions: [{ question: { type: "codebase" } }],
    });

    const result = await startExerciseAttemptAction("token-1");

    expect(result.success).toBe(true);
    expect(prismaMock.exerciseAttempt.update).toHaveBeenCalledWith({
      where: { id: "ass-1" },
      data: {
        status: "in_progress",
        startedAt: expect.any(Date),
        codebaseStartedAt: expect.any(Date),
      },
    });
  });

  it("returns the refusal of an ended session", async () => {
    assertTokenLive.mockRejectedValue(new UserError("L'esercizio non è più attivo"));
    expect(await startExerciseAttemptAction("token-1")).toEqual({
      success: false,
      error: "L'esercizio non è più attivo",
    });
  });
});

describe("submitAnswerAction", () => {
  it("refuses a question outside the exercise attempt", async () => {
    prismaMock.exercise.findUnique.mockResolvedValue({
      exerciseQuestions: [{ questionId: "other" }],
    });

    const result = await submitAnswerAction("token-1", "q1", 1);

    expect(result).toEqual({
      success: false,
      error: "Domanda non valida per questo esercizio",
    });
  });

  it("refuses answers on a completed exercise attempt", async () => {
    assertTokenLive.mockResolvedValue({ ...live, status: "completed" });
    prismaMock.exercise.findUnique.mockResolvedValue({
      exerciseQuestions: [
        { questionId: "q1", question: { type: "multiple_choice" } },
      ],
    });

    expect(await submitAnswerAction("token-1", "q1", 1)).toEqual({
      success: false,
      error: "L'esercizio è già concluso",
    });
  });

  it("refuses answers on a codebase question", async () => {
    assertTokenLive.mockResolvedValue({
      ...live,
      status: "in_progress",
      startedAt: new Date(),
    });
    prismaMock.exercise.findUnique.mockResolvedValue({
      exerciseQuestions: [{ questionId: "cb-1", question: { type: "codebase" } }],
    });

    expect(await submitAnswerAction("token-1", "cb-1", "done")).toEqual({
      success: false,
      error:
        "Le domande di tipo Codebase non prevedono una risposta nel browser",
    });
  });

  it("closes an expired exercise attempt and refuses the answer", async () => {
    assertTokenLive.mockResolvedValue({
      ...live,
      status: "in_progress",
      startedAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
      timeLimit: 30,
    });
    prismaMock.exercise.findUnique.mockResolvedValue({
      exerciseQuestions: [
        { questionId: "q1", question: { type: "multiple_choice" } },
      ],
    });

    expect(await submitAnswerAction("token-1", "q1", 1)).toEqual({
      success: false,
      error: "Il tempo a disposizione è scaduto",
    });
    expect(prismaMock.exerciseAttempt.update).toHaveBeenCalledWith({
      where: { id: "ass-1" },
      data: { status: "completed", completedAt: expect.any(Date) },
    });
  });

  it("stores the answer in the exercise attempt", async () => {
    assertTokenLive.mockResolvedValue({
      ...live,
      status: "in_progress",
      startedAt: new Date(),
      answers: { q0: 3 },
    });
    prismaMock.exercise.findUnique.mockResolvedValue({
      exerciseQuestions: [
        { questionId: "q1", question: { type: "multiple_choice" } },
      ],
    });

    const result = await submitAnswerAction("token-1", "q1", 1);

    expect(result).toEqual({ success: true });
    expect(prismaMock.exerciseAttempt.update).toHaveBeenCalledWith({
      where: { id: "ass-1" },
      data: { answers: { q0: 3, q1: 1 } },
    });
  });

  it("refuses an invalid answer payload", async () => {
    const result = await submitAnswerAction("", "q1", 1);
    expect(result.success).toBe(false);
    expect(assertTokenLive).not.toHaveBeenCalled();
  });
});

describe("startCodebaseStepAction", () => {
  it("records codebaseStartedAt on first start and keeps it on repeat", async () => {
    prismaMock.exercise.findUnique.mockResolvedValue({
      exerciseQuestions: [{ question: { type: "codebase" } }],
    });

    const first = await startCodebaseStepAction("token-1");
    expect(first.success).toBe(true);
    expect(prismaMock.exerciseAttempt.update).toHaveBeenCalledWith({
      where: { id: "ass-1" },
      data: {
        status: "in_progress",
        startedAt: expect.any(Date),
        codebaseStartedAt: expect.any(Date),
      },
    });

    vi.clearAllMocks();
    const existing = new Date("2026-12-08T10:30:00.000Z");
    assertTokenLive.mockResolvedValue({
      ...live,
      status: "completed",
      codebaseStartedAt: existing,
    });
    prismaMock.exercise.findUnique.mockResolvedValue({
      exerciseQuestions: [{ question: { type: "codebase" } }],
    });

    const second = await startCodebaseStepAction("token-1");
    expect(second).toEqual({
      success: true,
      codebaseStartedAt: existing.toISOString(),
    });
    expect(prismaMock.exerciseAttempt.update).not.toHaveBeenCalled();
  });

  it("refuses when the exercise has no codebase question", async () => {
    prismaMock.exercise.findUnique.mockResolvedValue({
      exerciseQuestions: [{ question: { type: "open_question" } }],
    });

    expect(await startCodebaseStepAction("token-1")).toEqual({
      success: false,
      error: "Questo esercizio non prevede una fase Codebase",
    });
  });
});

describe("completeExerciseAttemptAction", () => {
  it("closes an open exercise attempt", async () => {
    await completeExerciseAttemptAction("token-1");
    expect(prismaMock.exerciseAttempt.update).toHaveBeenCalledWith({
      where: { id: "ass-1" },
      data: { status: "completed", completedAt: expect.any(Date) },
    });
  });

  it("does not reopen a completed or cancelled exercise attempt", async () => {
    for (const status of ["completed", "cancelled"]) {
      assertTokenLive.mockResolvedValue({ ...live, status });
      await completeExerciseAttemptAction("token-1");
      expect(prismaMock.exerciseAttempt.update).not.toHaveBeenCalled();
    }
  });
});

describe("closeExpiredExerciseAttemptAction", () => {
  it("requires a signed-in user", async () => {
    vi.mocked(requireUser).mockRejectedValue(
      new Error("UNAUTHENTICATED"),
    );
    const result = await closeExpiredExerciseAttemptAction("ass-1");
    expect(result).toEqual({
      success: false,
      error: "Sessione scaduta. Accedi di nuovo per continuare.",
    });
  });

  it("refuses an unknown exercise attempt", async () => {
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue(null);
    expect(await closeExpiredExerciseAttemptAction("ass-1")).toEqual({
      success: false,
      error: "Esercizio non trovato",
    });
  });

  it("closes an expired exercise attempt", async () => {
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue({
      id: "ass-1",
      status: "in_progress",
      startedAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
      exercise: { timeLimit: 30 },
    });

    expect(await closeExpiredExerciseAttemptAction("ass-1")).toEqual({
      success: true,
      closed: true,
    });
    expect(prismaMock.exerciseAttempt.update).toHaveBeenCalledWith({
      where: { id: "ass-1" },
      data: { status: "completed", completedAt: expect.any(Date) },
    });
  });

  it("leaves a exercise attempt within its time limit open", async () => {
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue({
      id: "ass-1",
      status: "in_progress",
      startedAt: new Date(),
      exercise: { timeLimit: 30 },
    });

    expect(await closeExpiredExerciseAttemptAction("ass-1")).toEqual({
      success: true,
      closed: false,
    });
    expect(prismaMock.exerciseAttempt.update).not.toHaveBeenCalled();
  });
});
