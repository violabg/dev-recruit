import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  phaseSession: { findUnique: vi.fn() },
  exercise: { findUnique: vi.fn() },
  exerciseAttempt: {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
}));

// Who may write is the access oracle's (access.oracle.test.ts): here every guard lets the call through
vi.mock("@/lib/services/access", () => ({
  assertAdmin: vi.fn(),
  assertOrganizer: vi.fn(),
  assertPhasePreparer: vi.fn(),
  assertExerciseEditor: vi.fn(),
  assertSessionMember: vi.fn(),
  assertConductor: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ default: prismaMock }));

const generateExerciseAttemptToken = vi.hoisted(() => vi.fn());
vi.mock("@/lib/utils/token", () => ({ generateExerciseAttemptToken }));

import {
  assertTokenLive,
  cancelSessionExercise,
  openSessionExercise,
} from "@/lib/services/session-exercises";

type Tx = typeof prismaMock;
const asTx = (tx: Tx) => tx as never;
const actor = { userId: "user-1", role: "user" as const };

const sessionRow = (overrides: Record<string, unknown> = {}) => ({
  id: "sess-1",
  status: "in_progress",
  interviewers: [],
  applicationPhase: {
    positionPhaseId: "phase-1",
    application: { id: "app-1", candidateId: "cand-1", positionId: "pos-1" },
  },
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  generateExerciseAttemptToken.mockResolvedValue("token-1");
});

describe("openSessionExercise", () => {
  it("refuses an unknown session", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(null);
    await expect(
      openSessionExercise(actor, { sessionId: "missing" }),
    ).rejects.toThrow("Sessione non trovata");
  });

  it("refuses a session that is not in progress", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(
      sessionRow({ status: "scheduled" }),
    );
    await expect(
      openSessionExercise(actor, { sessionId: "sess-1" }),
    ).rejects.toThrow("L'esercizio si apre solo durante la sessione");
  });

  it("refuses a phase without a exercise", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());
    prismaMock.exercise.findUnique.mockResolvedValue(null);
    await expect(
      openSessionExercise(actor, { sessionId: "sess-1" }),
    ).rejects.toThrow("La fase non ha un esercizio");
  });

  it("returns the same exercise attempt on a second press", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());
    prismaMock.exercise.findUnique.mockResolvedValue({ id: "exercise-1" });
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue({
      id: "ass-1",
      token: "token-old",
    });

    const result = await openSessionExercise(actor, { sessionId: "sess-1" });

    expect(result).toEqual({
      applicationId: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
      sessionId: "sess-1",
      exerciseAttemptId: "ass-1",
      token: "token-old",
      created: false,
    });
    expect(prismaMock.exerciseAttempt.create).not.toHaveBeenCalled();
  });

  it("creates the pending exercise attempt of the session", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());
    prismaMock.exercise.findUnique.mockResolvedValue({ id: "exercise-1" });
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue(null);
    prismaMock.exerciseAttempt.create.mockResolvedValue({
      id: "ass-new",
      token: "token-new",
    });

    const result = await openSessionExercise(actor, { sessionId: "sess-1" });

    expect(prismaMock.exerciseAttempt.create).toHaveBeenCalledWith({
      data: {
        phaseSessionId: "sess-1",
        candidateId: "cand-1",
        exerciseId: "exercise-1",
        status: "pending",
        token: "token-1",
        answers: {},
      },
      select: { id: true, token: true },
    });
    expect(result).toMatchObject({ exerciseAttemptId: "ass-new", created: true });
  });
});

describe("assertTokenLive", () => {
  it("refuses an unknown token", async () => {
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue(null);
    await expect(assertTokenLive(asTx(prismaMock), "token")).rejects.toThrow(
      "Esercizio non trovato",
    );
  });

  it("refuses a cancelled exercise attempt", async () => {
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue({
      id: "ass-1",
      exerciseId: "exercise-1",
      status: "cancelled",
      startedAt: null,
      answers: null,
      phaseSession: { status: "in_progress" },
      exercise: { timeLimit: null },
    });
    await expect(assertTokenLive(asTx(prismaMock), "token")).rejects.toThrow(
      "L'esercizio non è più attivo",
    );
  });

  it("refuses a exercise attempt whose session is no longer live", async () => {
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue({
      id: "ass-1",
      exerciseId: "exercise-1",
      status: "in_progress",
      startedAt: null,
      answers: null,
      phaseSession: { status: "completed" },
      exercise: { timeLimit: 30 },
    });
    await expect(assertTokenLive(asTx(prismaMock), "token")).rejects.toThrow(
      "L'esercizio non è più attivo",
    );
  });

  it("returns the exercise attempt while its session is in progress", async () => {
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue({
      id: "ass-1",
      exerciseId: "exercise-1",
      status: "in_progress",
      startedAt: new Date("2026-11-18T10:00:00.000Z"),
      answers: { q1: 2 },
      phaseSession: { status: "in_progress" },
      exercise: { timeLimit: 30 },
    });

    await expect(assertTokenLive(asTx(prismaMock), "token")).resolves.toEqual({
      id: "ass-1",
      exerciseId: "exercise-1",
      status: "in_progress",
      startedAt: new Date("2026-11-18T10:00:00.000Z"),
      answers: { q1: 2 },
      timeLimit: 30,
    });
  });
});

describe("cancelSessionExercise", () => {
  it("returns null without a exercise attempt", async () => {
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue(null);
    expect(await cancelSessionExercise(asTx(prismaMock), "sess-1")).toBeNull();
  });

  it("cancels a pending or in-progress exercise attempt", async () => {
    for (const status of ["pending", "in_progress"]) {
      prismaMock.exerciseAttempt.findUnique.mockResolvedValue({
        id: "ass-1",
        status,
      });
      expect(await cancelSessionExercise(asTx(prismaMock), "sess-1")).toBe("ass-1");
      expect(prismaMock.exerciseAttempt.update).toHaveBeenLastCalledWith({
        where: { id: "ass-1" },
        data: { status: "cancelled" },
      });
    }
  });

  it("leaves a completed exercise attempt as it is", async () => {
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue({
      id: "ass-1",
      status: "completed",
    });
    expect(await cancelSessionExercise(asTx(prismaMock), "sess-1")).toBe("ass-1");
    expect(prismaMock.exerciseAttempt.update).not.toHaveBeenCalled();
  });
});
