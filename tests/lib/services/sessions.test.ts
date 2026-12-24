import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { databaseOver } from "@/tests/mocks/memory-db";

const prismaMock = vi.hoisted(() => ({
  phaseSession: {
    findUnique: vi.fn(),
    count: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  sessionInterviewer: {
    findUnique: vi.fn(),
    deleteMany: vi.fn(),
    createMany: vi.fn(),
  },
  user: { count: vi.fn() },
  sessionFeedback: { count: vi.fn() },
  exerciseAttempt: { findUnique: vi.fn(), update: vi.fn() },
  exercise: { findUnique: vi.fn() },
  applicationPhase: { findUnique: vi.fn(), update: vi.fn() },
  sessionPreparationItem: { deleteMany: vi.fn(), createMany: vi.fn() },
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

vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver(prismaMock),
}));

const refreshPhaseStatus = vi.hoisted(() => vi.fn());
const createFeedbackDrafts = vi.hoisted(() => vi.fn());
const cancelSessionExercise = vi.hoisted(() => vi.fn());

vi.mock("@/lib/services/application-phases", () => ({ refreshPhaseStatus }));
vi.mock("@/lib/services/session-feedback", () => ({ createFeedbackDrafts }));
vi.mock("@/lib/services/session-exercises", () => ({ cancelSessionExercise }));

import {
  assertInterviewersExist,
  assertSessionStatus,
  cancelSession,
  completeSession,
  loadSession,
  markSessionNoShow,
  requireSessionInterviewer,
  rescheduleSession,
  saveSessionQuestions,
  scheduleSession,
  startSession,
} from "@/lib/services/sessions";

type Tx = typeof prismaMock;
const asTx = (tx: Tx) => databaseOver(tx);
const actor = { userId: "user-1", role: "user" as const };

const sessionRow = (overrides: Record<string, unknown> = {}) => ({
  id: "sess-1",
  status: "scheduled",
  applicationPhaseId: "ap-1",
  scheduledAt: new Date("2026-11-18T10:00:00.000Z"),
  interviewers: [{ userId: "user-1" }, { userId: "user-2" }],
  applicationPhase: {
    applicationId: "app-1",
    positionPhaseId: "phase-1",
    application: { candidateId: "cand-1", positionId: "pos-1" },
  },
  ...overrides,
});

const when = {
  scheduledAt: "2026-11-18T10:00:00+01:00",
  durationMinutes: 60,
  interviewerIds: ["user-1"],
};

beforeEach(() => {
  vi.clearAllMocks();
  // Every date of these tests is after the clock
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-01T00:00:00.000Z"));
  prismaMock.phaseSession.findMany.mockResolvedValue([]);
  prismaMock.$transaction.mockImplementation((fn: (tx: Tx) => unknown) =>
    fn(prismaMock),
  );
  refreshPhaseStatus.mockResolvedValue("session_planned");
  createFeedbackDrafts.mockResolvedValue(["fb-1"]);
  cancelSessionExercise.mockResolvedValue("ass-1");
});

describe("loadSession", () => {
  it("loads the session with its application ids", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());
    const session = await loadSession(asTx(prismaMock), "sess-1");
    expect(session).toEqual({
      id: "sess-1",
      status: "scheduled",
      applicationPhaseId: "ap-1",
      applicationId: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
      positionPhaseId: "phase-1",
      interviewerIds: ["user-1", "user-2"],
    });
  });

  it("refuses an unknown session", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(null);
    await expect(loadSession(asTx(prismaMock), "missing")).rejects.toThrow(
      "Sessione non trovata",
    );
  });
});

describe("assertSessionStatus", () => {
  it("accepts an allowed status", () => {
    expect(() => assertSessionStatus({ status: "scheduled" }, ["scheduled"])).not.toThrow();
  });

  it("refuses a status outside the list with the default message", () => {
    expect(() => assertSessionStatus({ status: "completed" }, ["scheduled"])).toThrow(
      "Operazione non consentita nello stato attuale della sessione",
    );
  });

  it("uses the caller's message", () => {
    expect(() =>
      assertSessionStatus({ status: "completed" }, ["scheduled"], "Messaggio"),
    ).toThrow("Messaggio");
  });
});

describe("requireSessionInterviewer", () => {
  it("passes for a panel member", async () => {
    prismaMock.sessionInterviewer.findUnique.mockResolvedValue({ id: "si-1" });
    await expect(
      requireSessionInterviewer(asTx(prismaMock), "sess-1", "user-1"),
    ).resolves.toBeUndefined();
  });

  it("refuses a user outside the panel", async () => {
    prismaMock.sessionInterviewer.findUnique.mockResolvedValue(null);
    await expect(
      requireSessionInterviewer(asTx(prismaMock), "sess-1", "other"),
    ).rejects.toThrow("Non partecipi a questa sessione");
  });
});

describe("assertInterviewersExist", () => {
  it("passes when every user exists and is not banned", async () => {
    prismaMock.user.count.mockResolvedValue(2);
    await expect(
      assertInterviewersExist(asTx(prismaMock), ["u1", "u2"]),
    ).resolves.toBeUndefined();
    expect(prismaMock.user.count).toHaveBeenCalledWith({
      where: { id: { in: ["u1", "u2"] }, banned: false },
    });
  });

  it("deduplicates the ids before checking", async () => {
    prismaMock.user.count.mockResolvedValue(1);
    await assertInterviewersExist(asTx(prismaMock), ["u1", "u1"]);
    expect(prismaMock.user.count).toHaveBeenCalledWith({
      where: { id: { in: ["u1"] }, banned: false },
    });
  });

  it("refuses a missing or banned user", async () => {
    prismaMock.user.count.mockResolvedValue(1);
    await expect(
      assertInterviewersExist(asTx(prismaMock), ["u1", "u2"]),
    ).rejects.toThrow("Uno o più intervistatori non sono utenti dell'app");
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("scheduleSession", () => {
  it("refuses invalid input before any query", async () => {
    await expect(
      scheduleSession(actor, {
        applicationPhaseId: "ap-1",
        ...when,
        durationMinutes: 5,
      }),
    ).rejects.toThrow("Durata minima 10 minuti");
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("refuses a missing or closed phase", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue(null);
    await expect(
      scheduleSession(actor, { applicationPhaseId: "ap-1", ...when }),
    ).rejects.toThrow("Candidatura non trovata o chiusa");
  });

  it("refuses a closed application", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue({
      id: "ap-1",
      status: "pending",
      application: {
        id: "app-1",
        candidateId: "cand-1",
        positionId: "pos-1",
        stage: "rejected",
      },
    });
    await expect(
      scheduleSession(actor, { applicationPhaseId: "ap-1", ...when }),
    ).rejects.toThrow("Candidatura non trovata o chiusa");
  });

  it("refuses an advanced or stopped phase", async () => {
    for (const status of ["advanced", "stopped"]) {
      prismaMock.applicationPhase.findUnique.mockResolvedValue({
        id: "ap-1",
        status,
        application: {
          id: "app-1",
          candidateId: "cand-1",
          positionId: "pos-1",
          stage: "in_phases",
        },
      });
      await expect(
        scheduleSession(actor, { applicationPhaseId: "ap-1", ...when }),
      ).rejects.toThrow("Candidatura non trovata o chiusa");
    }
  });

  it("refuses a phase that already has an active session", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue({
      id: "ap-1",
      status: "session_planned",
      application: {
        id: "app-1",
        candidateId: "cand-1",
        positionId: "pos-1",
        stage: "in_phases",
      },
    });
    prismaMock.phaseSession.count.mockResolvedValue(1);
    await expect(
      scheduleSession(actor, { applicationPhaseId: "ap-1", ...when }),
    ).rejects.toThrow("La fase ha già una sessione attiva");
  });

  it("creates the session with its panel and refreshes the phase", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue({
      id: "ap-1",
      status: "pending",
      application: {
        id: "app-1",
        candidateId: "cand-1",
        positionId: "pos-1",
        stage: "in_phases",
      },
    });
    prismaMock.phaseSession.count.mockResolvedValue(0);
    prismaMock.user.count.mockResolvedValue(2);
    prismaMock.phaseSession.create.mockResolvedValue({ id: "sess-new" });

    const result = await scheduleSession(actor, {
      applicationPhaseId: "ap-1",
      ...when,
      interviewerIds: ["user-1", "user-2"],
      meetingUrl: "",
    });

    expect(prismaMock.phaseSession.create).toHaveBeenCalledWith({
      data: {
        applicationPhaseId: "ap-1",
        scheduledAt: new Date("2026-11-18T10:00:00+01:00"),
        durationMinutes: 60,
        meetingUrl: null,
        createdBy: "user-1",
        interviewers: {
          create: [{ userId: "user-1" }, { userId: "user-2" }],
        },
      },
      select: { id: true },
    });
    expect(refreshPhaseStatus).toHaveBeenCalledWith(
      databaseOver(prismaMock),
      "ap-1",
    );
    expect(result).toMatchObject({
      applicationId: "app-1",
      sessionId: "sess-new",
      applicationPhaseId: "ap-1",
    });
  });

  describe("the session's date", () => {
    beforeEach(() => {
      prismaMock.applicationPhase.findUnique.mockResolvedValue({
        id: "ap-1",
        status: "pending",
        application: {
          id: "app-1",
          candidateId: "cand-1",
          positionId: "pos-1",
          stage: "in_phases",
        },
      });
      prismaMock.phaseSession.count.mockResolvedValue(0);
      prismaMock.user.count.mockResolvedValue(1);
      prismaMock.phaseSession.create.mockResolvedValue({ id: "sess-new" });
    });

    it("refuses a date in the past", async () => {
      await expect(
        scheduleSession(actor, {
          applicationPhaseId: "ap-1",
          ...when,
          scheduledAt: "2026-10-31T10:00:00.000Z",
        }),
      ).rejects.toThrow("La data della sessione è già passata");
      expect(prismaMock.phaseSession.create).not.toHaveBeenCalled();
    });

    it("refuses a start before another session of the application ends", async () => {
      prismaMock.phaseSession.findMany.mockResolvedValue([
        { status: "scheduled", scheduledAt: new Date("2026-11-18T08:30:00.000Z"), durationMinutes: 60, endedAt: null },
      ]);

      await expect(
        scheduleSession(actor, {
          applicationPhaseId: "ap-1",
          ...when,
          scheduledAt: "2026-11-18T09:00:00.000Z",
        }),
      ).rejects.toThrow(
        "La sessione deve iniziare dopo la fine delle altre sessioni della candidatura",
      );
      expect(prismaMock.phaseSession.findMany).toHaveBeenCalledWith({
        where: {
          applicationPhase: { applicationId: "app-1" },
          status: { not: "cancelled" },
        },
        select: {
          status: true,
          scheduledAt: true,
          durationMinutes: true,
          endedAt: true,
        },
      });
      expect(prismaMock.phaseSession.create).not.toHaveBeenCalled();
    });

    it("counts a held interview until it really ended", async () => {
      prismaMock.phaseSession.findMany.mockResolvedValue([
        // Planned until 09:00, ended at 08:20
        { status: "completed", scheduledAt: new Date("2026-11-18T08:00:00.000Z"), durationMinutes: 60, endedAt: new Date("2026-11-18T08:20:00.000Z") },
      ]);

      await scheduleSession(actor, {
        applicationPhaseId: "ap-1",
        ...when,
        scheduledAt: "2026-11-18T08:30:00.000Z",
      });

      expect(prismaMock.phaseSession.create).toHaveBeenCalled();
    });

    it("accepts a start exactly when another session ends", async () => {
      prismaMock.phaseSession.findMany.mockResolvedValue([
        { status: "scheduled", scheduledAt: new Date("2026-11-18T08:00:00.000Z"), durationMinutes: 60, endedAt: null },
      ]);

      await scheduleSession(actor, {
        applicationPhaseId: "ap-1",
        ...when,
        scheduledAt: "2026-11-18T09:00:00.000Z",
      });

      expect(prismaMock.phaseSession.create).toHaveBeenCalled();
    });
  });
});

describe("rescheduleSession", () => {
  it("refuses a session that is not scheduled", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(
      sessionRow({ status: "in_progress" }),
    );
    await expect(
      rescheduleSession(actor, { sessionId: "sess-1", ...when }),
    ).rejects.toThrow(
      "Operazione non consentita nello stato attuale della sessione",
    );
  });

  it("refuses to remove an interviewer who has already written", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());
    prismaMock.user.count.mockResolvedValue(1);
    prismaMock.sessionFeedback.count.mockResolvedValue(1);

    await expect(
      rescheduleSession(actor, { sessionId: "sess-1", ...when }),
    ).rejects.toThrow(
      "Un intervistatore che ha già scritto i riscontri non si può togliere",
    );
    expect(prismaMock.sessionFeedback.count).toHaveBeenCalledWith({
      where: { sessionId: "sess-1", interviewerId: { notIn: when.interviewerIds } },
    });
    expect(prismaMock.sessionInterviewer.deleteMany).not.toHaveBeenCalled();
  });

  it("replaces the panel and increments the sequence", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());
    prismaMock.user.count.mockResolvedValue(2);
    prismaMock.sessionFeedback.count.mockResolvedValue(0);

    const result = await rescheduleSession(actor, {
      sessionId: "sess-1",
      scheduledAt: "2026-11-20T09:00:00+01:00",
      durationMinutes: 90,
      meetingUrl: "https://example.com/meet",
      interviewerIds: ["user-1", "user-3"],
    });

    expect(prismaMock.sessionInterviewer.deleteMany).toHaveBeenCalledWith({
      where: { sessionId: "sess-1" },
    });
    expect(prismaMock.sessionInterviewer.createMany).toHaveBeenCalledWith({
      data: [
        { sessionId: "sess-1", userId: "user-1" },
        { sessionId: "sess-1", userId: "user-3" },
      ],
    });
    // Its own date never counts against it
    expect(prismaMock.phaseSession.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: { not: "sess-1" } }),
      }),
    );
    expect(prismaMock.phaseSession.update).toHaveBeenCalledWith({
      where: { id: "sess-1" },
      data: {
        scheduledAt: new Date("2026-11-20T09:00:00+01:00"),
        durationMinutes: 90,
        meetingUrl: "https://example.com/meet",
        sequence: { increment: 1 },
      },
    });
    expect(result).toMatchObject({ sessionId: "sess-1", applicationPhaseId: "ap-1" });
  });
});

describe("cancelSession and markSessionNoShow", () => {
  it("refuse a session that is not scheduled", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(
      sessionRow({ status: "in_progress" }),
    );
    await expect(
      cancelSession(actor, { sessionId: "sess-1" }),
    ).rejects.toThrow("Operazione non consentita nello stato attuale della sessione");
    await expect(
      markSessionNoShow(actor, { sessionId: "sess-1" }),
    ).rejects.toThrow("Operazione non consentita nello stato attuale della sessione");
  });

  it("closes the session, cancels its exercise attempt and refreshes the phase", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());

    await cancelSession(actor, { sessionId: "sess-1" });

    expect(prismaMock.phaseSession.update).toHaveBeenCalledWith({
      where: { id: "sess-1" },
      data: { status: "cancelled" },
    });
    expect(cancelSessionExercise).toHaveBeenCalledWith(
      databaseOver(prismaMock),
      "sess-1",
    );
    expect(refreshPhaseStatus).toHaveBeenCalledWith(
      databaseOver(prismaMock),
      "ap-1",
    );
  });

  it("marks the no show", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());
    await markSessionNoShow(actor, { sessionId: "sess-1" });
    expect(prismaMock.phaseSession.update).toHaveBeenCalledWith({
      where: { id: "sess-1" },
      data: { status: "no_show" },
    });
  });
});

describe("startSession", () => {
  it("refuses a session that is not scheduled", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(
      sessionRow({ status: "completed" }),
    );
    await expect(startSession(actor, { sessionId: "sess-1" })).rejects.toThrow(
      "Operazione non consentita nello stato attuale della sessione",
    );
  });

  it("starts the session and creates the feedback drafts", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());

    await startSession(actor, { sessionId: "sess-1" });

    expect(prismaMock.phaseSession.update).toHaveBeenCalledWith({
      where: { id: "sess-1" },
      data: { status: "in_progress", startedAt: expect.any(Date) },
    });
    expect(createFeedbackDrafts).toHaveBeenCalledWith(
      databaseOver(prismaMock),
      "sess-1",
    );
  });
});

describe("completeSession", () => {
  it("refuses a session that is not in progress", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());
    await expect(
      completeSession(actor, { sessionId: "sess-1" }),
    ).rejects.toThrow("Operazione non consentita nello stato attuale della sessione");
  });

  it("completes an in-progress exercise attempt with the answers given", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(
      sessionRow({ status: "in_progress" }),
    );
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue({
      id: "ass-1",
      status: "in_progress",
    });

    const result = await completeSession(actor, { sessionId: "sess-1" });

    expect(prismaMock.exerciseAttempt.update).toHaveBeenCalledWith({
      where: { id: "ass-1" },
      data: { status: "completed", completedAt: expect.any(Date) },
    });
    expect(refreshPhaseStatus).toHaveBeenCalledWith(
      databaseOver(prismaMock),
      "ap-1",
    );
    expect(result.exerciseAttemptId).toBe("ass-1");
  });

  it("cancels a pending exercise attempt", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(
      sessionRow({ status: "in_progress" }),
    );
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue({
      id: "ass-2",
      status: "pending",
    });

    await completeSession(actor, { sessionId: "sess-1" });

    expect(prismaMock.exerciseAttempt.update).toHaveBeenCalledWith({
      where: { id: "ass-2" },
      data: { status: "cancelled" },
    });
  });

  it("returns no exercise attempt when the session has no exercise", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(
      sessionRow({ status: "in_progress" }),
    );
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue(null);

    const result = await completeSession(actor, { sessionId: "sess-1" });

    expect(prismaMock.exerciseAttempt.update).not.toHaveBeenCalled();
    expect(result.exerciseAttemptId).toBeNull();
  });
});

describe("saveSessionQuestions", () => {
  it("refuses a session that is not scheduled", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(
      sessionRow({ status: "in_progress" }),
    );
    await expect(
      saveSessionQuestions(actor, { sessionId: "sess-1", questions: [] }),
    ).rejects.toThrow(
      "Le domande personalizzate si modificano solo prima della sessione",
    );
  });

  it("replaces the questions of a scheduled session", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());

    await saveSessionQuestions(actor, {
      sessionId: "sess-1",
      questions: [
        { text: "Perché Node.js?", origin: "cv", sourceRef: "CV" },
        { text: "Come gestisci i conflitti?", origin: "manual" },
      ],
    });

    expect(prismaMock.sessionPreparationItem.deleteMany).toHaveBeenCalledWith({
      where: { sessionId: "sess-1" },
    });
    expect(prismaMock.sessionPreparationItem.createMany).toHaveBeenCalledWith({
      data: [
        {
          sessionId: "sess-1",
          text: "Perché Node.js?",
          order: 0,
          origin: "cv",
          sourceRef: "CV",
        },
        {
          sessionId: "sess-1",
          text: "Come gestisci i conflitti?",
          order: 1,
          origin: "manual",
          sourceRef: null,
        },
      ],
    });
  });

  it("clears the questions when the list is empty", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());
    await saveSessionQuestions(actor, { sessionId: "sess-1", questions: [] });
    expect(prismaMock.sessionPreparationItem.deleteMany).toHaveBeenCalledWith({
      where: { sessionId: "sess-1" },
    });
    expect(prismaMock.sessionPreparationItem.createMany).toHaveBeenCalledWith({ data: [] });
  });
});
