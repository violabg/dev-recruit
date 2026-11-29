import { beforeEach, describe, expect, it, vi } from "vitest";

const tx = vi.hoisted(() => ({
  application: { findUnique: vi.fn(), update: vi.fn() },
  positionPhase: { findFirst: vi.fn() },
  applicationPhase: { findUnique: vi.fn() },
  position: { findUnique: vi.fn() },
  reason: { findUnique: vi.fn() },
  sessionFeedback: { findMany: vi.fn() },
  session: { findMany: vi.fn() },
  $transaction: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ default: tx }));

const setApplicationStage = vi.hoisted(() => vi.fn());
vi.mock("@/lib/services/applications", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/services/applications")>()),
  setApplicationStage,
}));

import { recordFinalDecision } from "@/lib/services/application-decisions";

const actor = { userId: "user-owner", role: "user" as const };

const application = (overrides: Record<string, unknown> = {}) => ({
  id: "app-1",
  candidateId: "cand-1",
  positionId: "pos-1",
  decision: null,
  position: { engagementType: "internal" as const },
  ...overrides,
});

const baseInput = { applicationId: "app-1", outcome: "hired" as const };

beforeEach(() => {
  vi.clearAllMocks();
  tx.$transaction.mockImplementation((fn: (client: typeof tx) => unknown) =>
    fn(tx),
  );
  tx.application.findUnique.mockResolvedValue(application());
  tx.position.findUnique.mockResolvedValue({ ownerId: "user-owner" });
  tx.positionPhase.findFirst.mockResolvedValue({ id: "phase-last" });
  tx.applicationPhase.findUnique.mockResolvedValue({ status: "advanced" });
  setApplicationStage.mockResolvedValue({
    applicationId: "app-1",
    candidateId: "cand-1",
    positionId: "pos-1",
    stage: "hired",
    changed: true,
  });
});

describe("recordFinalDecision", () => {
  it("refuses an unknown application", async () => {
    tx.application.findUnique.mockResolvedValue(null);
    await expect(recordFinalDecision(actor, baseInput)).rejects.toThrow(
      "Candidatura non trovata",
    );
  });

  it("refuses a user who is not the responsible of the position", async () => {
    tx.position.findUnique.mockResolvedValue({ ownerId: "someone-else" });
    await expect(recordFinalDecision(actor, baseInput)).rejects.toThrow(
      "Solo il responsabile della posizione può decidere",
    );
  });

  it("refuses an unknown position", async () => {
    tx.position.findUnique.mockResolvedValue(null);
    await expect(recordFinalDecision(actor, baseInput)).rejects.toThrow(
      "Posizione non trovata",
    );
  });

  it("refuses an application already decided", async () => {
    tx.application.findUnique.mockResolvedValue(
      application({ decision: "hired" }),
    );
    await expect(recordFinalDecision(actor, baseInput)).rejects.toThrow(
      "Decisione già registrata: correggila dall'area admin",
    );
  });

  it("refuses before the last phase is advanced", async () => {
    tx.applicationPhase.findUnique.mockResolvedValue({
      status: "awaiting_decision",
    });
    await expect(recordFinalDecision(actor, baseInput)).rejects.toThrow(
      "La candidatura non ha concluso tutte le fasi",
    );
  });

  it("refuses when the position has no phases", async () => {
    tx.positionPhase.findFirst.mockResolvedValue(null);
    await expect(recordFinalDecision(actor, baseInput)).rejects.toThrow(
      "La candidatura non ha concluso tutte le fasi",
    );
  });

  it("refuses hired on an external engagement", async () => {
    tx.application.findUnique.mockResolvedValue(
      application({ position: { engagementType: "external" } }),
    );
    await expect(recordFinalDecision(actor, baseInput)).rejects.toThrow(
      "Esito non valido per il tipo di ingaggio",
    );
  });

  it("refuses engaged on an internal engagement", async () => {
    await expect(
      recordFinalDecision(actor, {
        applicationId: "app-1",
        outcome: "engaged",
      }),
    ).rejects.toThrow("Esito non valido per il tipo di ingaggio");
  });

  it("refuses a rejected decision without a reason", async () => {
    await expect(
      recordFinalDecision(actor, {
        applicationId: "app-1",
        outcome: "rejected",
      }),
    ).rejects.toThrow("Motivo non valido");
  });

  it("refuses a missing or inactive reason", async () => {
    tx.reason.findUnique.mockResolvedValue(null);
    await expect(
      recordFinalDecision(actor, {
        applicationId: "app-1",
        outcome: "rejected",
        reasonId: "reason-1",
      }),
    ).rejects.toThrow("Motivo non valido");

    tx.reason.findUnique.mockResolvedValue({ id: "reason-1", isActive: false });
    await expect(
      recordFinalDecision(actor, {
        applicationId: "app-1",
        outcome: "rejected",
        reasonId: "reason-1",
      }),
    ).rejects.toThrow("Motivo non valido");
  });

  it("records a hired decision with its economic terms", async () => {
    const result = await recordFinalDecision(actor, {
      ...baseInput,
      salary: 42000,
      contractType: "Tempo indeterminato",
      note: "Inizio a gennaio",
    });

    expect(tx.application.update).toHaveBeenCalledWith({
      where: { id: "app-1" },
      data: {
        decision: "hired",
        decisionReasonId: null,
        decisionNote: "Inizio a gennaio",
        decisionSalary: 42000,
        decisionContractType: "Tempo indeterminato",
        decisionDailyRate: null,
        decisionDurationMonths: null,
        decidedBy: "user-owner",
        decidedAt: expect.any(Date),
      },
    });
    expect(setApplicationStage).toHaveBeenCalledWith(tx, "app-1", "hired");
    expect(result).toEqual({
      applicationId: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
      stage: "hired",
    });
  });

  it("records an engaged decision with rate and duration only", async () => {
    tx.application.findUnique.mockResolvedValue(
      application({ position: { engagementType: "external" } }),
    );

    await recordFinalDecision(actor, {
      applicationId: "app-1",
      outcome: "engaged",
      dailyRate: 450,
      durationMonths: 6,
    });

    expect(tx.application.update).toHaveBeenCalledWith({
      where: { id: "app-1" },
      data: {
        decision: "engaged",
        decisionReasonId: null,
        decisionNote: null,
        decisionSalary: null,
        decisionContractType: null,
        decisionDailyRate: 450,
        decisionDurationMonths: 6,
        decidedBy: "user-owner",
        decidedAt: expect.any(Date),
      },
    });
    expect(setApplicationStage).toHaveBeenCalledWith(tx, "app-1", "engaged");
  });

  it("records a rejected decision with its reason", async () => {
    tx.reason.findUnique.mockResolvedValue({ id: "reason-1", isActive: true });

    await recordFinalDecision(actor, {
      applicationId: "app-1",
      outcome: "rejected",
      reasonId: "reason-1",
    });

    expect(tx.application.update).toHaveBeenCalledWith({
      where: { id: "app-1" },
      data: expect.objectContaining({
        decision: "rejected",
        decisionReasonId: "reason-1",
        decisionSalary: null,
        decisionDailyRate: null,
      }),
    });
    expect(setApplicationStage).toHaveBeenCalledWith(
      tx,
      "app-1",
      "rejected",
    );
  });

  it("never reads feedbacks or sessions", async () => {
    await recordFinalDecision(actor, baseInput);
    expect(tx.sessionFeedback.findMany).not.toHaveBeenCalled();
    expect(tx.session.findMany).not.toHaveBeenCalled();
  });
});
