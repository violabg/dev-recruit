import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  phaseSession: { findUnique: vi.fn() },
  quiz: { findUnique: vi.fn() },
  assessment: {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({ default: prismaMock }));

const generateAssessmentToken = vi.hoisted(() => vi.fn());
vi.mock("@/lib/utils/token", () => ({ generateAssessmentToken }));

import {
  assertTokenLive,
  cancelSessionTest,
  openSessionTest,
} from "@/lib/services/session-tests";

type Tx = typeof prismaMock;
const asTx = (tx: Tx) => tx as never;
const actor = { userId: "user-1", role: "user" as const };

const sessionRow = (overrides: Record<string, unknown> = {}) => ({
  id: "sess-1",
  status: "in_progress",
  applicationPhase: {
    positionPhaseId: "phase-1",
    application: { id: "app-1", candidateId: "cand-1", positionId: "pos-1" },
  },
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  generateAssessmentToken.mockResolvedValue("token-1");
});

describe("openSessionTest", () => {
  it("refuses an unknown session", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(null);
    await expect(
      openSessionTest(actor, { sessionId: "missing" }),
    ).rejects.toThrow("Sessione non trovata");
  });

  it("refuses a session that is not in progress", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(
      sessionRow({ status: "scheduled" }),
    );
    await expect(
      openSessionTest(actor, { sessionId: "sess-1" }),
    ).rejects.toThrow("Il test si apre solo durante la sessione");
  });

  it("refuses a phase without a test", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());
    prismaMock.quiz.findUnique.mockResolvedValue(null);
    await expect(
      openSessionTest(actor, { sessionId: "sess-1" }),
    ).rejects.toThrow("La fase non ha un test");
  });

  it("returns the same assessment on a second press", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());
    prismaMock.quiz.findUnique.mockResolvedValue({ id: "quiz-1" });
    prismaMock.assessment.findUnique.mockResolvedValue({
      id: "ass-1",
      token: "token-old",
    });

    const result = await openSessionTest(actor, { sessionId: "sess-1" });

    expect(result).toEqual({
      applicationId: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
      sessionId: "sess-1",
      assessmentId: "ass-1",
      token: "token-old",
      created: false,
    });
    expect(prismaMock.assessment.create).not.toHaveBeenCalled();
  });

  it("creates the pending assessment of the session", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());
    prismaMock.quiz.findUnique.mockResolvedValue({ id: "quiz-1" });
    prismaMock.assessment.findUnique.mockResolvedValue(null);
    prismaMock.assessment.create.mockResolvedValue({
      id: "ass-new",
      token: "token-new",
    });

    const result = await openSessionTest(actor, { sessionId: "sess-1" });

    expect(prismaMock.assessment.create).toHaveBeenCalledWith({
      data: {
        phaseSessionId: "sess-1",
        candidateId: "cand-1",
        quizId: "quiz-1",
        status: "pending",
        token: "token-1",
        answers: {},
      },
      select: { id: true, token: true },
    });
    expect(result).toMatchObject({ assessmentId: "ass-new", created: true });
  });
});

describe("assertTokenLive", () => {
  it("refuses an unknown token", async () => {
    prismaMock.assessment.findUnique.mockResolvedValue(null);
    await expect(assertTokenLive(asTx(prismaMock), "token")).rejects.toThrow(
      "Test non trovato",
    );
  });

  it("refuses a cancelled test", async () => {
    prismaMock.assessment.findUnique.mockResolvedValue({
      id: "ass-1",
      quizId: "quiz-1",
      status: "cancelled",
      startedAt: null,
      answers: null,
      phaseSession: { status: "in_progress" },
      quiz: { timeLimit: null },
    });
    await expect(assertTokenLive(asTx(prismaMock), "token")).rejects.toThrow(
      "Il test non è più attivo",
    );
  });

  it("refuses a test whose session is no longer live", async () => {
    prismaMock.assessment.findUnique.mockResolvedValue({
      id: "ass-1",
      quizId: "quiz-1",
      status: "in_progress",
      startedAt: null,
      answers: null,
      phaseSession: { status: "completed" },
      quiz: { timeLimit: 30 },
    });
    await expect(assertTokenLive(asTx(prismaMock), "token")).rejects.toThrow(
      "Il test non è più attivo",
    );
  });

  it("returns the test while its session is in progress", async () => {
    prismaMock.assessment.findUnique.mockResolvedValue({
      id: "ass-1",
      quizId: "quiz-1",
      status: "in_progress",
      startedAt: new Date("2026-11-18T10:00:00.000Z"),
      answers: { q1: 2 },
      phaseSession: { status: "in_progress" },
      quiz: { timeLimit: 30 },
    });

    await expect(assertTokenLive(asTx(prismaMock), "token")).resolves.toEqual({
      id: "ass-1",
      quizId: "quiz-1",
      status: "in_progress",
      startedAt: new Date("2026-11-18T10:00:00.000Z"),
      answers: { q1: 2 },
      timeLimit: 30,
    });
  });
});

describe("cancelSessionTest", () => {
  it("returns null without a test", async () => {
    prismaMock.assessment.findUnique.mockResolvedValue(null);
    expect(await cancelSessionTest(asTx(prismaMock), "sess-1")).toBeNull();
  });

  it("cancels a pending or in-progress test", async () => {
    for (const status of ["pending", "in_progress"]) {
      prismaMock.assessment.findUnique.mockResolvedValue({
        id: "ass-1",
        status,
      });
      expect(await cancelSessionTest(asTx(prismaMock), "sess-1")).toBe("ass-1");
      expect(prismaMock.assessment.update).toHaveBeenLastCalledWith({
        where: { id: "ass-1" },
        data: { status: "cancelled" },
      });
    }
  });

  it("leaves a completed test as it is", async () => {
    prismaMock.assessment.findUnique.mockResolvedValue({
      id: "ass-1",
      status: "completed",
    });
    expect(await cancelSessionTest(asTx(prismaMock), "sess-1")).toBe("ass-1");
    expect(prismaMock.assessment.update).not.toHaveBeenCalled();
  });
});
