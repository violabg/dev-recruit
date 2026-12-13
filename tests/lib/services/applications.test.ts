import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  application: {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    count: vi.fn(),
  },
  applicationPhase: {
    findUnique: vi.fn(),
    create: vi.fn(),
    count: vi.fn(),
  },
  position: { findUnique: vi.fn(), findMany: vi.fn() },
  positionPhase: { findFirst: vi.fn() },
  reason: { findUnique: vi.fn() },
  candidate: { findMany: vi.fn() },
  $transaction: vi.fn(),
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

import {
  addApplicationToPosition,
  addCandidatesToPosition,
  assertPositionOwner,
  otherResponsibleNames,
  setApplicationStage,
  triageApplication,
  updateApplicationPracticalInfo,
} from "@/lib/services/applications";

type Tx = typeof prismaMock;
const asTx = (tx: Tx) => tx as never;
const actor = { userId: "user-owner", role: "user" as const };

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.$transaction.mockImplementation((fn: (tx: Tx) => unknown) =>
    fn(prismaMock),
  );
});

describe("assertPositionOwner", () => {
  it("passes for the responsible", async () => {
    prismaMock.position.findUnique.mockResolvedValue({ ownerId: "user-owner" });
    await expect(
      assertPositionOwner(asTx(prismaMock), "pos-1", "user-owner"),
    ).resolves.toBeUndefined();
  });

  it("refuses another user", async () => {
    prismaMock.position.findUnique.mockResolvedValue({ ownerId: "other" });
    await expect(
      assertPositionOwner(asTx(prismaMock), "pos-1", "user-owner"),
    ).rejects.toThrow("Solo il responsabile della posizione può decidere");
  });

  it("refuses an unknown position", async () => {
    prismaMock.position.findUnique.mockResolvedValue(null);
    await expect(
      assertPositionOwner(asTx(prismaMock), "pos-1", "user-owner"),
    ).rejects.toThrow("Posizione non trovata");
  });
});

describe("setApplicationStage", () => {
  const application = {
    id: "app-1",
    candidateId: "cand-1",
    positionId: "pos-1",
    stage: "triage",
  };

  it("refuses an unknown application", async () => {
    prismaMock.application.findUnique.mockResolvedValue(null);
    await expect(
      setApplicationStage(asTx(prismaMock), "app-1", "in_phases"),
    ).rejects.toThrow("Candidatura non trovata");
  });

  it("writes nothing when the stage does not change", async () => {
    prismaMock.application.findUnique.mockResolvedValue(application);
    const result = await setApplicationStage(
      asTx(prismaMock),
      "app-1",
      "triage",
    );
    expect(result.changed).toBe(false);
    expect(prismaMock.application.update).not.toHaveBeenCalled();
  });

  it("writes the stage and its change time", async () => {
    prismaMock.application.findUnique.mockResolvedValue(application);
    const result = await setApplicationStage(
      asTx(prismaMock),
      "app-1",
      "in_phases",
    );
    expect(prismaMock.application.update).toHaveBeenCalledWith({
      where: { id: "app-1" },
      data: { stage: "in_phases", stageChangedAt: expect.any(Date) },
    });
    expect(result).toMatchObject({ stage: "in_phases", changed: true });
  });
});

describe("triageApplication", () => {
  const application = {
    id: "app-1",
    candidateId: "cand-1",
    positionId: "pos-1",
    stage: "triage",
  };

  it("refuses an unknown application", async () => {
    prismaMock.application.findUnique.mockResolvedValue(null);
    await expect(
      triageApplication(actor, { applicationId: "missing", outcome: "in_selection" }),
    ).rejects.toThrow("Candidatura non trovata");
  });

  it("refuses a user who is not the responsible", async () => {
    prismaMock.application.findUnique.mockResolvedValue(application);
    prismaMock.position.findUnique.mockResolvedValue({ ownerId: "other" });
    await expect(
      triageApplication(actor, { applicationId: "app-1", outcome: "in_selection" }),
    ).rejects.toThrow("Solo il responsabile della posizione può decidere");
  });

  it("refuses an application that is not in triage", async () => {
    prismaMock.application.findUnique.mockResolvedValue({
      ...application,
      stage: "in_phases",
    });
    prismaMock.position.findUnique.mockResolvedValue({ ownerId: "user-owner" });
    await expect(
      triageApplication(actor, { applicationId: "app-1", outcome: "in_selection" }),
    ).rejects.toThrow("La candidatura non è in triage");
  });

  it("refuses a position without phases", async () => {
    prismaMock.application.findUnique.mockResolvedValue(application);
    prismaMock.position.findUnique.mockResolvedValue({ ownerId: "user-owner" });
    prismaMock.positionPhase.findFirst.mockResolvedValue(null);
    await expect(
      triageApplication(actor, { applicationId: "app-1", outcome: "in_selection" }),
    ).rejects.toThrow("La posizione non ha fasi: aggiungine una");
  });

  it("enters the first phase and moves the application in phases", async () => {
    prismaMock.application.findUnique.mockResolvedValue(application);
    prismaMock.position.findUnique.mockResolvedValue({ ownerId: "user-owner" });
    prismaMock.positionPhase.findFirst.mockResolvedValue({ id: "phase-1" });
    prismaMock.applicationPhase.findUnique.mockResolvedValue(null);
    prismaMock.applicationPhase.create.mockResolvedValue({ id: "ap-1" });

    const result = await triageApplication(actor, {
      applicationId: "app-1",
      outcome: "in_selection",
      note: "Buon profilo",
    });

    expect(prismaMock.application.update).toHaveBeenCalledWith({
      where: { id: "app-1" },
      data: {
        stage: "in_phases",
        stageChangedAt: expect.any(Date),
        triagedAt: expect.any(Date),
        triagedBy: "user-owner",
        triageNote: "Buon profilo",
      },
    });
    expect(result).toMatchObject({
      stage: "in_phases",
      applicationPhaseId: "ap-1",
    });
  });

  it("scartato refuses a missing or inactive reason", async () => {
    prismaMock.application.findUnique.mockResolvedValue(application);
    prismaMock.position.findUnique.mockResolvedValue({ ownerId: "user-owner" });

    prismaMock.reason.findUnique.mockResolvedValue(null);
    await expect(
      triageApplication(actor, {
        applicationId: "app-1",
        outcome: "rejected",
        reasonId: "reason-1",
      }),
    ).rejects.toThrow("Motivo non valido");

    prismaMock.reason.findUnique.mockResolvedValue({
      id: "reason-1",
      isActive: false,
    });
    await expect(
      triageApplication(actor, {
        applicationId: "app-1",
        outcome: "rejected",
        reasonId: "reason-1",
      }),
    ).rejects.toThrow("Motivo non valido");
  });

  it("scartato closes the application with its reason", async () => {
    prismaMock.application.findUnique.mockResolvedValue(application);
    prismaMock.position.findUnique.mockResolvedValue({ ownerId: "user-owner" });
    prismaMock.reason.findUnique.mockResolvedValue({
      id: "reason-1",
      isActive: true,
    });

    const result = await triageApplication(actor, {
      applicationId: "app-1",
      outcome: "rejected",
      reasonId: "reason-1",
      note: "Non in linea",
    });

    expect(prismaMock.application.update).toHaveBeenCalledWith({
      where: { id: "app-1" },
      data: {
        stage: "rejected",
        stageChangedAt: expect.any(Date),
        triageReasonId: "reason-1",
        triageNote: "Non in linea",
        triagedAt: expect.any(Date),
        triagedBy: "user-owner",
      },
    });
    expect(result).toMatchObject({
      stage: "rejected",
      applicationPhaseId: null,
    });
  });
});

describe("addApplicationToPosition", () => {
  it("refuses an unknown application", async () => {
    prismaMock.application.findUnique.mockResolvedValue(null);
    await expect(
      addApplicationToPosition(actor, {
        applicationId: "missing",
        positionId: "pos-2",
      }),
    ).rejects.toThrow("Candidatura non trovata");
  });

  it("refuses when the source is still open", async () => {
    prismaMock.application.findUnique.mockResolvedValue({
      id: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
      stage: "in_phases",
    });
    prismaMock.applicationPhase.count.mockResolvedValue(0);
    await expect(
      addApplicationToPosition(actor, {
        applicationId: "app-1",
        positionId: "pos-2",
      }),
    ).rejects.toThrow(
      "Si può aggiungere a un'altra posizione solo da una candidatura fermata o scartata",
    );
  });

  it("refuses a duplicate application on the target position", async () => {
    prismaMock.application.findUnique
      .mockResolvedValueOnce({
        id: "app-1",
        candidateId: "cand-1",
        positionId: "pos-1",
        stage: "rejected",
      })
      .mockResolvedValueOnce({ id: "app-2" });
    prismaMock.position.findUnique.mockResolvedValue({
      id: "pos-2",
      status: "open",
    });
    await expect(
      addApplicationToPosition(actor, {
        applicationId: "app-1",
        positionId: "pos-2",
      }),
    ).rejects.toThrow("Il candidato è già candidato per questa posizione");
  });

  it("refuses a closed target position", async () => {
    prismaMock.application.findUnique.mockResolvedValue({
      id: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
      stage: "rejected",
    });
    prismaMock.position.findUnique.mockResolvedValue({
      id: "pos-2",
      status: "closed",
    });
    await expect(
      addApplicationToPosition(actor, {
        applicationId: "app-1",
        positionId: "pos-2",
      }),
    ).rejects.toThrow("Posizione non disponibile");
  });

  it("creates a new application in triage", async () => {
    prismaMock.application.findUnique
      .mockResolvedValueOnce({
        id: "app-1",
        candidateId: "cand-1",
        positionId: "pos-1",
        stage: "rejected",
      })
      .mockResolvedValueOnce(null);
    prismaMock.position.findUnique.mockResolvedValue({
      id: "pos-2",
      status: "open",
    });
    prismaMock.application.count.mockResolvedValue(1);
    prismaMock.application.create.mockResolvedValue({ id: "app-2" });

    const result = await addApplicationToPosition(actor, {
      applicationId: "app-1",
      positionId: "pos-2",
    });

    expect(prismaMock.application.create).toHaveBeenCalledWith({
      data: { candidateId: "cand-1", positionId: "pos-2", stage: "triage" },
      select: { id: true },
    });
    expect(result).toEqual({
      applicationId: "app-2",
      candidateId: "cand-1",
      positionId: "pos-2",
    });
  });
});

describe("addCandidatesToPosition", () => {
  const tx = () => prismaMock as never;

  it("refuses an unknown position", async () => {
    prismaMock.position.findUnique.mockResolvedValue(null);
    await expect(
      addCandidatesToPosition(tx(), { positionId: "pos-1", candidateIds: ["c1"] }),
    ).rejects.toThrow("Posizione non trovata");
  });

  it("refuses unknown candidates", async () => {
    prismaMock.position.findUnique.mockResolvedValue({ id: "pos-1" });
    prismaMock.candidate.findMany.mockResolvedValue([]);
    await expect(
      addCandidatesToPosition(tx(), { positionId: "pos-1", candidateIds: ["c1"] }),
    ).rejects.toThrow("Uno o più candidati selezionati non esistono");
  });

  it("skips a candidate already applied to the position", async () => {
    prismaMock.position.findUnique.mockResolvedValue({ id: "pos-1" });
    prismaMock.candidate.findMany.mockResolvedValue([
      {
        id: "c1",
        applications: [{ positionId: "pos-1", stage: "triage" }],
      },
    ]);

    const result = await addCandidatesToPosition(tx(), {
      positionId: "pos-1",
      candidateIds: ["c1"],
    });

    expect(result).toEqual({ created: [], skipped: ["c1"] });
    expect(prismaMock.application.create).not.toHaveBeenCalled();
  });

  it("adds a candidate who already has many open applications", async () => {
    prismaMock.position.findUnique.mockResolvedValue({ id: "pos-1" });
    prismaMock.candidate.findMany.mockResolvedValue([
      {
        id: "c1",
        applications: Array.from({ length: 12 }, (_, i) => ({
          positionId: `other-${i}`,
          stage: "in_phases",
        })),
      },
    ]);
    prismaMock.application.create.mockResolvedValue({ id: "new-app" });

    const result = await addCandidatesToPosition(tx(), {
      positionId: "pos-1",
      candidateIds: ["c1"],
    });

    expect(result.created).toHaveLength(1);
  });

  it("creates one application per candidate", async () => {
    prismaMock.position.findUnique.mockResolvedValue({ id: "pos-1" });
    prismaMock.candidate.findMany.mockResolvedValue([
      { id: "c1", applications: [] },
      { id: "c2", applications: [] },
    ]);
    prismaMock.application.create
      .mockResolvedValueOnce({ id: "app-1" })
      .mockResolvedValueOnce({ id: "app-2" });

    const result = await addCandidatesToPosition(tx(), {
      positionId: "pos-1",
      candidateIds: ["c1", "c2"],
    });

    expect(result.created).toEqual([
      { applicationId: "app-1", candidateId: "c1", positionId: "pos-1" },
      { applicationId: "app-2", candidateId: "c2", positionId: "pos-1" },
    ]);
  });
});

describe("updateApplicationPracticalInfo", () => {
  it("refuses an unknown application", async () => {
    prismaMock.application.findUnique.mockResolvedValue(null);
    await expect(
      updateApplicationPracticalInfo(actor, {
        applicationId: "missing",
        practicalInfo: {},
      }),
    ).rejects.toThrow("Candidatura non trovata");
  });

  it("refuses invalid practical information", async () => {
    await expect(
      updateApplicationPracticalInfo(actor, {
        applicationId: "app-1",
        practicalInfo: { expectedCompensation: -1 },
      }),
    ).rejects.toThrow("Valore non valido");
  });

  it("saves the practical information", async () => {
    prismaMock.application.findUnique.mockResolvedValue({
      id: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
    });

    const result = await updateApplicationPracticalInfo(actor, {
      applicationId: "app-1",
      practicalInfo: { expectedCompensation: 40000, workMode: "hybrid" },
    });

    expect(prismaMock.application.update).toHaveBeenCalledWith({
      where: { id: "app-1" },
      data: { practicalInfo: { expectedCompensation: 40000, workMode: "hybrid" } },
    });
    expect(result).toEqual({
      applicationId: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
    });
  });
});

describe("otherResponsibleNames", () => {
  it("returns each other responsible once, skipping the user's positions", async () => {
    prismaMock.position.findMany.mockResolvedValue([
      { owner: { name: "Anna Conti" } },
      { owner: { name: "Anna Conti" } },
    ]);

    const names = await otherResponsibleNames(
      asTx(prismaMock),
      ["pos-1", "pos-2"],
      "user-owner",
    );

    expect(names).toEqual(["Anna Conti"]);
    expect(prismaMock.position.findMany).toHaveBeenCalledWith({
      where: { id: { in: ["pos-1", "pos-2"] }, ownerId: { not: "user-owner" } },
      select: { owner: { select: { name: true } } },
    });
  });

  it("reads nothing without positions", async () => {
    expect(
      await otherResponsibleNames(asTx(prismaMock), [], "user-owner"),
    ).toEqual([]);
    expect(prismaMock.position.findMany).not.toHaveBeenCalled();
  });
});
