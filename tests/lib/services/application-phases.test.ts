import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  applicationPhase: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    count: vi.fn(),
  },
  phaseSession: {
    findFirst: vi.fn(),
    update: vi.fn(),
  },
  exerciseAttempt: {
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  positionPhase: {
    findFirst: vi.fn(),
  },
  position: {
    findUnique: vi.fn(),
  },
  application: {
    findUnique: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  reason: {
    findUnique: vi.fn(),
  },
  $transaction: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ default: prismaMock }));

import {
  advanceApplicationPhase,
  assertPhaseNotReached,
  currentApplicationPhase,
  enterPhase,
  refreshPhaseStatus,
  stopApplication,
} from "@/lib/services/application-phases";

type Tx = typeof prismaMock;

const asTx = (tx: Tx) => tx as never;

const actor = { userId: "user-owner", role: "user" as const };

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.$transaction.mockImplementation((fn: (tx: Tx) => unknown) =>
    fn(prismaMock),
  );
});

describe("enterPhase", () => {
  it("returns the existing row of the pair", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue({ id: "ap-1" });
    const result = await enterPhase(asTx(prismaMock), "app-1", "phase-1");
    expect(result).toEqual({ applicationPhaseId: "ap-1" });
    expect(prismaMock.applicationPhase.create).not.toHaveBeenCalled();
  });

  it("creates the phase in pending", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue(null);
    prismaMock.applicationPhase.create.mockResolvedValue({ id: "ap-new" });
    const result = await enterPhase(asTx(prismaMock), "app-1", "phase-1");
    expect(prismaMock.applicationPhase.create).toHaveBeenCalledWith({
      data: { applicationId: "app-1", positionPhaseId: "phase-1", status: "pending" },
      select: { id: true },
    });
    expect(result).toEqual({ applicationPhaseId: "ap-new" });
  });
});

describe("currentApplicationPhase", () => {
  it("returns null when the application has no reached phase", async () => {
    prismaMock.applicationPhase.findMany.mockResolvedValue([]);
    expect(await currentApplicationPhase(asTx(prismaMock), "app-1")).toBeNull();
  });

  it("returns the highest phase that is not advanced", async () => {
    prismaMock.applicationPhase.findMany.mockResolvedValue([
      {
        id: "ap-2",
        positionPhaseId: "phase-2",
        status: "session_planned",
        positionPhase: { order: 1 },
      },
      {
        id: "ap-1",
        positionPhaseId: "phase-1",
        status: "advanced",
        positionPhase: { order: 0 },
      },
    ]);
    expect(await currentApplicationPhase(asTx(prismaMock), "app-1")).toEqual({
      id: "ap-2",
      positionPhaseId: "phase-2",
      status: "session_planned",
      order: 1,
    });
  });

  it("returns the last advanced phase when every reached phase is advanced", async () => {
    prismaMock.applicationPhase.findMany.mockResolvedValue([
      {
        id: "ap-2",
        positionPhaseId: "phase-2",
        status: "advanced",
        positionPhase: { order: 1 },
      },
    ]);
    expect(
      (await currentApplicationPhase(asTx(prismaMock), "app-1"))?.id,
    ).toBe("ap-2");
  });
});

describe("refreshPhaseStatus", () => {
  const phaseRow = (overrides: Record<string, unknown> = {}) => ({
    id: "ap-1",
    status: "pending",
    sessions: [],
    ...overrides,
  });

  it("keeps advanced and stopped phases as they are", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue(
      phaseRow({ status: "advanced" }),
    );
    expect(await refreshPhaseStatus(asTx(prismaMock), "ap-1")).toBe("advanced");
    expect(prismaMock.applicationPhase.update).not.toHaveBeenCalled();
  });

  it("plans the phase while a session is scheduled or in progress", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue(
      phaseRow({
        sessions: [
          { status: "scheduled", interviewers: [], feedbacks: [] },
        ],
      }),
    );
    expect(await refreshPhaseStatus(asTx(prismaMock), "ap-1")).toBe(
      "session_planned",
    );
  });

  it("awaits the decision when the completed session has every feedback submitted", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue(
      phaseRow({
        sessions: [
          {
            status: "completed",
            interviewers: [{ userId: "u1" }, { userId: "u2" }],
            feedbacks: [
              { interviewerId: "u1", status: "submitted" },
              { interviewerId: "u2", status: "submitted" },
            ],
          },
        ],
      }),
    );
    expect(await refreshPhaseStatus(asTx(prismaMock), "ap-1")).toBe(
      "awaiting_decision",
    );
  });

  it("stays planned when a completed session misses a feedback", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue(
      phaseRow({
        sessions: [
          {
            status: "completed",
            interviewers: [{ userId: "u1" }, { userId: "u2" }],
            feedbacks: [{ interviewerId: "u1", status: "submitted" }],
          },
        ],
      }),
    );
    expect(await refreshPhaseStatus(asTx(prismaMock), "ap-1")).toBe(
      "session_planned",
    );
  });

  it("goes back to pending without sessions", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue(phaseRow());
    expect(await refreshPhaseStatus(asTx(prismaMock), "ap-1")).toBe("pending");
  });

  it("refuses an unknown phase", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue(null);
    await expect(
      refreshPhaseStatus(asTx(prismaMock), "missing"),
    ).rejects.toThrow("Fase non trovata");
  });
});

describe("advanceApplicationPhase", () => {
  const phase = (overrides: Record<string, unknown> = {}) => ({
    id: "ap-1",
    status: "awaiting_decision",
    positionPhase: { positionId: "pos-1", order: 1 },
    application: {
      id: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
      stage: "in_phases",
    },
    ...overrides,
  });

  it("refuses an unknown phase", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue(null);
    await expect(
      advanceApplicationPhase(actor, { applicationPhaseId: "missing" }),
    ).rejects.toThrow("Fase non trovata");
  });

  it("refuses a user who is not the responsible of the position", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue(phase());
    prismaMock.position.findUnique.mockResolvedValue({ ownerId: "other" });
    await expect(
      advanceApplicationPhase(actor, { applicationPhaseId: "ap-1" }),
    ).rejects.toThrow("Solo il responsabile della posizione può decidere");
  });

  it("refuses an unknown position", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue(phase());
    prismaMock.position.findUnique.mockResolvedValue(null);
    await expect(
      advanceApplicationPhase(actor, { applicationPhaseId: "ap-1" }),
    ).rejects.toThrow("Posizione non trovata");
  });

  it("refuses a closed application", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue(
      phase({ application: { ...phase().application, stage: "rejected" } }),
    );
    prismaMock.position.findUnique.mockResolvedValue({ ownerId: "user-owner" });
    await expect(
      advanceApplicationPhase(actor, { applicationPhaseId: "ap-1" }),
    ).rejects.toThrow("La candidatura è già chiusa");
  });

  it("refuses a phase without every feedback", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue(
      phase({ status: "session_planned" }),
    );
    prismaMock.position.findUnique.mockResolvedValue({ ownerId: "user-owner" });
    await expect(
      advanceApplicationPhase(actor, { applicationPhaseId: "ap-1" }),
    ).rejects.toThrow("La fase non ha ancora tutti i riscontri");
  });

  it("advances and enters the next phase", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue(phase());
    prismaMock.position.findUnique.mockResolvedValue({ ownerId: "user-owner" });
    prismaMock.positionPhase.findFirst.mockResolvedValue({ id: "phase-3" });
    prismaMock.applicationPhase.findUnique
      .mockResolvedValueOnce(phase())
      .mockResolvedValueOnce(null);
    prismaMock.applicationPhase.create.mockResolvedValue({ id: "ap-3" });

    const result = await advanceApplicationPhase(actor, {
      applicationPhaseId: "ap-1",
    });

    expect(prismaMock.applicationPhase.update).toHaveBeenCalledWith({
      where: { id: "ap-1" },
      data: {
        outcome: "advance",
        status: "advanced",
        decidedBy: "user-owner",
        decidedAt: expect.any(Date),
      },
    });
    expect(result).toMatchObject({
      applicationPhaseId: "ap-1",
      nextApplicationPhaseId: "ap-3",
      stage: "in_phases",
    });
  });

  it("advances without a next phase after the last one", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue(phase());
    prismaMock.position.findUnique.mockResolvedValue({ ownerId: "user-owner" });
    prismaMock.positionPhase.findFirst.mockResolvedValue(null);

    const result = await advanceApplicationPhase(actor, {
      applicationPhaseId: "ap-1",
    });

    expect(result.nextApplicationPhaseId).toBeNull();
  });
});

describe("stopApplication", () => {
  const application = (overrides: Record<string, unknown> = {}) => ({
    id: "app-1",
    candidateId: "cand-1",
    positionId: "pos-1",
    stage: "in_phases",
    ...overrides,
  });

  it("refuses an unknown application", async () => {
    prismaMock.application.findUnique.mockResolvedValue(null);
    await expect(
      stopApplication(actor, { applicationId: "missing", reasonId: "r1" }),
    ).rejects.toThrow("Candidatura non trovata");
  });

  it("refuses a user who is not the responsible", async () => {
    prismaMock.application.findUnique.mockResolvedValue(application());
    prismaMock.position.findUnique.mockResolvedValue({ ownerId: "other" });
    await expect(
      stopApplication(actor, { applicationId: "app-1", reasonId: "r1" }),
    ).rejects.toThrow("Solo il responsabile della posizione può decidere");
  });

  it("refuses a closed application", async () => {
    prismaMock.application.findUnique.mockResolvedValue(
      application({ stage: "hired" }),
    );
    prismaMock.position.findUnique.mockResolvedValue({ ownerId: "user-owner" });
    await expect(
      stopApplication(actor, { applicationId: "app-1", reasonId: "r1" }),
    ).rejects.toThrow("La candidatura è già chiusa");
  });

  it("refuses a stop in triage", async () => {
    prismaMock.application.findUnique.mockResolvedValue(
      application({ stage: "triage" }),
    );
    prismaMock.position.findUnique.mockResolvedValue({ ownerId: "user-owner" });
    await expect(
      stopApplication(actor, { applicationId: "app-1", reasonId: "r1" }),
    ).rejects.toThrow("In triage usa Scarta");
  });

  it("refuses a missing or inactive reason", async () => {
    prismaMock.application.findUnique.mockResolvedValue(application());
    prismaMock.position.findUnique.mockResolvedValue({ ownerId: "user-owner" });
    prismaMock.reason.findUnique.mockResolvedValue(null);
    await expect(
      stopApplication(actor, { applicationId: "app-1", reasonId: "r1" }),
    ).rejects.toThrow("Motivo non valido");

    prismaMock.reason.findUnique.mockResolvedValue({ id: "r1", isActive: false });
    await expect(
      stopApplication(actor, { applicationId: "app-1", reasonId: "r1" }),
    ).rejects.toThrow("Motivo non valido");
  });

  it("refuses a stop after the last phase was advanced", async () => {
    prismaMock.application.findUnique.mockResolvedValue(application());
    prismaMock.position.findUnique.mockResolvedValue({ ownerId: "user-owner" });
    prismaMock.reason.findUnique.mockResolvedValue({ id: "r1", isActive: true });
    prismaMock.applicationPhase.findMany.mockResolvedValue([
      {
        id: "ap-3",
        positionPhaseId: "phase-3",
        status: "advanced",
        positionPhase: { order: 3 },
      },
    ]);

    await expect(
      stopApplication(actor, { applicationId: "app-1", reasonId: "r1" }),
    ).rejects.toThrow(
      "Dopo l'ultima fase la candidatura si scarta con la decisione finale",
    );
    expect(prismaMock.applicationPhase.update).not.toHaveBeenCalled();
    expect(prismaMock.application.update).not.toHaveBeenCalled();
  });

  it("stops the current phase, cancels the active session and its exercise attempt, rejects the application", async () => {
    prismaMock.application.findUnique.mockResolvedValue(application());
    prismaMock.position.findUnique.mockResolvedValue({ ownerId: "user-owner" });
    prismaMock.reason.findUnique.mockResolvedValue({ id: "r1", isActive: true });
    prismaMock.applicationPhase.findMany.mockResolvedValue([
      {
        id: "ap-2",
        positionPhaseId: "phase-2",
        status: "session_planned",
        positionPhase: { order: 1 },
      },
    ]);
    prismaMock.phaseSession.findFirst.mockResolvedValue({ id: "sess-1" });
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue({
      id: "ass-1",
      status: "in_progress",
    });
    prismaMock.application.findUnique
      .mockResolvedValueOnce(application())
      .mockResolvedValueOnce({
        id: "app-1",
        candidateId: "cand-1",
        positionId: "pos-1",
        stage: "in_phases",
      });

    const result = await stopApplication(actor, {
      applicationId: "app-1",
      reasonId: "r1",
      note: "Aspettative troppo alte",
    });

    expect(prismaMock.applicationPhase.update).toHaveBeenCalledWith({
      where: { id: "ap-2" },
      data: {
        outcome: "stop",
        status: "stopped",
        reasonId: "r1",
        note: "Aspettative troppo alte",
        decidedBy: "user-owner",
        decidedAt: expect.any(Date),
      },
    });
    expect(prismaMock.phaseSession.update).toHaveBeenCalledWith({
      where: { id: "sess-1" },
      data: { status: "cancelled" },
    });
    expect(prismaMock.exerciseAttempt.update).toHaveBeenCalledWith({
      where: { id: "ass-1" },
      data: { status: "cancelled" },
    });
    expect(prismaMock.application.updateMany).toHaveBeenCalledWith({
      where: { id: "app-1", stage: { not: "rejected" } },
      data: { stage: "rejected", stageChangedAt: expect.any(Date) },
    });
    expect(result.applicationPhaseId).toBe("ap-2");
  });
});

describe("assertPhaseNotReached", () => {
  it("passes when no application reached the phase", async () => {
    prismaMock.applicationPhase.count.mockResolvedValue(0);
    await expect(
      assertPhaseNotReached(asTx(prismaMock), "phase-1"),
    ).resolves.toBeUndefined();
  });

  it("refuses a phase already reached", async () => {
    prismaMock.applicationPhase.count.mockResolvedValue(1);
    await expect(
      assertPhaseNotReached(asTx(prismaMock), "phase-1"),
    ).rejects.toThrow(
      "La fase è già stata raggiunta da una candidatura e non si può togliere",
    );
  });
});
