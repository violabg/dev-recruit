import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  position: { findUnique: vi.fn(), update: vi.fn(), delete: vi.fn() },
  positionPhase: { findUnique: vi.fn(), update: vi.fn(), delete: vi.fn() },
  candidate: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  application: {
    findUnique: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  applicationPhase: {
    findUnique: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  exercise: { findUnique: vi.fn(), update: vi.fn(), delete: vi.fn() },
  question: { findUnique: vi.fn(), delete: vi.fn() },
  phaseSession: { findUnique: vi.fn(), update: vi.fn(), delete: vi.fn() },
  sessionFeedback: { findUnique: vi.fn(), update: vi.fn(), delete: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ default: prismaMock }));

const refreshPhaseStatus = vi.hoisted(() => vi.fn());
vi.mock("@/lib/services/application-phases", () => ({ refreshPhaseStatus }));

const createFeedbackDrafts = vi.hoisted(() => vi.fn());
vi.mock("@/lib/services/session-feedback", () => ({ createFeedbackDrafts }));

import {
  adminDeleteApplication,
  adminDeleteApplicationPhase,
  adminDeleteCandidate,
  adminDeleteFeedback,
  adminDeletePosition,
  adminDeletePositionPhase,
  adminDeleteQuestion,
  adminDeleteExercise,
  adminDeleteSession,
  adminUpdateApplication,
  adminUpdateApplicationPhase,
  adminUpdateCandidate,
  adminUpdateDecision,
  adminUpdateFeedback,
  adminUpdatePosition,
  adminUpdatePositionPhase,
  adminUpdateExercise,
  adminUpdateSession,
} from "@/lib/services/admin-corrections";

const client = prismaMock as never;

const sessionRef = {
  id: "sess-1",
  applicationPhaseId: "ap-1",
  applicationPhase: {
    applicationId: "app-1",
    application: { candidateId: "cand-1", positionId: "pos-1" },
  },
};

const feedbackRef = {
  id: "fb-1",
  session: { ...sessionRef, status: "completed" },
};

beforeEach(() => {
  vi.clearAllMocks();
  refreshPhaseStatus.mockResolvedValue("session_planned");
});

describe("positions", () => {
  it("refuses an interviewer as responsible and writes nothing", async () => {
    prismaMock.position.findUnique.mockResolvedValue({ id: "pos-1" });
    prismaMock.user.findUnique.mockResolvedValue({
      actor: "interviewer",
      banned: false,
    });

    await expect(
      adminUpdatePosition("pos-1", {
        title: "Backend",
        ownerId: "user-interviewer",
        status: "open",
        engagementType: "internal",
      } as never),
    ).rejects.toThrow(
      "Il responsabile della posizione deve essere un Responsabile o un Amministratore",
    );
    expect(prismaMock.position.update).not.toHaveBeenCalled();
  });

  it("updates every editable field", async () => {
    prismaMock.position.findUnique.mockResolvedValue({ id: "pos-1" });
    prismaMock.user.findUnique.mockResolvedValue({
      actor: "admin",
      banned: false,
    });
    await adminUpdatePosition("pos-1", {
      title: "Backend",
      description: "  ",
      ownerId: "user-owner",
      status: "open",
      engagementType: "internal",
      experienceLevel: "senior",
      skills: ["Node.js"],
      softSkills: ["Comunicazione"],
      contractType: " ",
    });
    expect(prismaMock.position.update).toHaveBeenCalledWith({
      where: { id: "pos-1" },
      data: {
        title: "Backend",
        description: null,
        ownerId: "user-owner",
        status: "open",
        engagementType: "internal",
        experienceLevel: "senior",
        skills: ["Node.js"],
        softSkills: ["Comunicazione"],
        contractType: null,
      },
    });
  });

  it("refuses an unknown position", async () => {
    prismaMock.position.findUnique.mockResolvedValue(null);
    await expect(
      adminUpdatePosition("pos-1", {
        title: "Backend",
        description: null,
        ownerId: "user-owner",
        status: "open",
        engagementType: "internal",
      }),
    ).rejects.toThrow("Elemento non trovato");
    await expect(adminDeletePosition("pos-1")).rejects.toThrow(
      "Elemento non trovato",
    );
  });

  it("deletes a position even with applications", async () => {
    prismaMock.position.findUnique.mockResolvedValue({ id: "pos-1" });
    await adminDeletePosition("pos-1");
    expect(prismaMock.position.delete).toHaveBeenCalledWith({
      where: { id: "pos-1" },
    });
  });
});

describe("position phases", () => {
  it("updates name and type", async () => {
    prismaMock.positionPhase.findUnique.mockResolvedValue({ positionId: "pos-1" });
    await adminUpdatePositionPhase("phase-1", {
      name: "Tecnico",
      type: "technical",
    });
    expect(prismaMock.positionPhase.update).toHaveBeenCalledWith({
      where: { id: "phase-1" },
      data: { name: "Tecnico", type: "technical" },
    });
  });

  it("refuses an unknown phase", async () => {
    prismaMock.positionPhase.findUnique.mockResolvedValue(null);
    await expect(
      adminUpdatePositionPhase("phase-1", { name: "Tecnico", type: "technical" }),
    ).rejects.toThrow("Elemento non trovato");
    await expect(adminDeletePositionPhase("phase-1")).rejects.toThrow(
      "Elemento non trovato",
    );
  });

  it("deletes a phase", async () => {
    prismaMock.positionPhase.findUnique.mockResolvedValue({ positionId: "pos-1" });
    await adminDeletePositionPhase("phase-1");
    expect(prismaMock.positionPhase.delete).toHaveBeenCalledWith({
      where: { id: "phase-1" },
    });
  });
});

describe("candidates", () => {
  const data = {
    firstName: "Elena",
    lastName: "Ricci",
    email: "elena@example.com",
    doNotContact: false,
    doNotContactNote: null,
  };

  it("refuses an unknown candidate", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue(null);
    await expect(adminUpdateCandidate(client, "cand-1", data)).rejects.toThrow(
      "Elemento non trovato",
    );
  });

  it("refuses an email of another candidate", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue({
      id: "cand-1",
      applications: [],
    });
    prismaMock.candidate.findFirst.mockResolvedValue({ id: "cand-2" });
    await expect(adminUpdateCandidate(client, "cand-1", data)).rejects.toThrow(
      "Email già usata da un altro candidato",
    );
  });

  it("updates the candidate and returns the position ids", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue({
      id: "cand-1",
      applications: [{ positionId: "pos-1" }, { positionId: "pos-1" }],
    });
    prismaMock.candidate.findFirst.mockResolvedValue(null);

    const result = await adminUpdateCandidate(client, "cand-1", data);

    expect(prismaMock.candidate.update).toHaveBeenCalledWith({
      where: { id: "cand-1" },
      data,
    });
    expect(result).toEqual({ candidateId: "cand-1", positionIds: ["pos-1"] });
  });

  it("deletes a candidate and returns its resume", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue({
      id: "cand-1",
      resumeUrl: "https://example.com/cv.pdf",
      applications: [{ positionId: "pos-1" }],
    });

    const result = await adminDeleteCandidate(client, "cand-1");

    expect(prismaMock.candidate.delete).toHaveBeenCalledWith({
      where: { id: "cand-1" },
    });
    expect(result).toEqual({
      candidateId: "cand-1",
      positionIds: ["pos-1"],
      resumeUrl: "https://example.com/cv.pdf",
    });
  });

  it("refuses deleting an unknown candidate", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue(null);
    await expect(adminDeleteCandidate(client, "cand-1")).rejects.toThrow(
      "Elemento non trovato",
    );
  });
});

describe("applications", () => {
  it("refuses an unknown application", async () => {
    prismaMock.application.findUnique.mockResolvedValue(null);
    await expect(
      adminUpdateApplication(client, "app-1", {
        stage: "triage",
        triageReasonId: null,
        triageNote: null,
        practicalInfo: null,
      }),
    ).rejects.toThrow("Elemento non trovato");
    await expect(adminDeleteApplication(client, "app-1")).rejects.toThrow(
      "Elemento non trovato",
    );
  });

  it("writes the stage and triage fields", async () => {
    prismaMock.application.findUnique.mockResolvedValue({
      id: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
      decision: null,
    });

    const result = await adminUpdateApplication(client, "app-1", {
      stage: "triage",
      triageReasonId: "reason-1",
      triageNote: "Nota",
      practicalInfo: { workMode: "remote" },
    });

    expect(prismaMock.application.update).toHaveBeenCalledWith({
      where: { id: "app-1" },
      data: {
        stage: "triage",
        stageChangedAt: expect.any(Date),
        triageReasonId: "reason-1",
        triageNote: "Nota",
        practicalInfo: { workMode: "remote" },
      },
    });
    expect(result).toEqual({
      applicationId: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
    });
  });

  it("clears the decision when reopened to triage or in phases", async () => {
    prismaMock.application.findUnique.mockResolvedValue({
      id: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
      decision: "hired",
    });

    await adminUpdateApplication(client, "app-1", {
      stage: "in_phases",
      triageReasonId: null,
      triageNote: null,
      practicalInfo: null,
    });

    expect(prismaMock.application.update).toHaveBeenCalledWith({
      where: { id: "app-1" },
      data: expect.objectContaining({
        decision: null,
        decisionReasonId: null,
        decisionSalary: null,
        decidedBy: null,
        decidedAt: null,
      }),
    });
  });

  it("keeps the decision when the stage stays closed", async () => {
    prismaMock.application.findUnique.mockResolvedValue({
      id: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
      decision: "hired",
    });

    await adminUpdateApplication(client, "app-1", {
      stage: "rejected",
      triageReasonId: null,
      triageNote: null,
      practicalInfo: null,
    });

    expect(prismaMock.application.update).toHaveBeenCalledWith({
      where: { id: "app-1" },
      data: expect.not.objectContaining({ decision: null }),
    });
  });

  it("deletes an application", async () => {
    prismaMock.application.findUnique.mockResolvedValue({
      id: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
    });
    const result = await adminDeleteApplication(client, "app-1");
    expect(prismaMock.application.delete).toHaveBeenCalledWith({
      where: { id: "app-1" },
    });
    expect(result).toEqual({
      applicationId: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
    });
  });
});

describe("application phases", () => {
  const phase = {
    id: "ap-1",
    application: { id: "app-1", candidateId: "cand-1", positionId: "pos-1" },
  };

  it("refuses an unknown phase", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue(null);
    await expect(
      adminUpdateApplicationPhase(client, "ap-1", {
        status: "pending",
        outcome: null,
        reasonId: null,
        note: null,
      }),
    ).rejects.toThrow("Elemento non trovato");
    await expect(
      adminDeleteApplicationPhase(client, "ap-1"),
    ).rejects.toThrow("Elemento non trovato");
  });

  it("updates the phase progress", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue(phase);
    const result = await adminUpdateApplicationPhase(client, "ap-1", {
      status: "stopped",
      outcome: "stop",
      reasonId: "reason-1",
      note: "Nota",
    });
    expect(prismaMock.applicationPhase.update).toHaveBeenCalledWith({
      where: { id: "ap-1" },
      data: {
        status: "stopped",
        outcome: "stop",
        reasonId: "reason-1",
        note: "Nota",
      },
    });
    expect(result.applicationPhaseId).toBe("ap-1");
  });

  it("deletes the phase", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue(phase);
    await adminDeleteApplicationPhase(client, "ap-1");
    expect(prismaMock.applicationPhase.delete).toHaveBeenCalledWith({
      where: { id: "ap-1" },
    });
  });
});

describe("decisions", () => {
  it("refuses an unknown application", async () => {
    prismaMock.application.findUnique.mockResolvedValue(null);
    await expect(
      adminUpdateDecision(client, "app-1", {
        decision: null,
        decisionReasonId: null,
        decisionNote: null,
        decisionSalary: null,
        decisionContractType: null,
        decisionDailyRate: null,
        decisionDurationMonths: null,
      }),
    ).rejects.toThrow("Elemento non trovato");
  });

  it("clears the decision and reopens the application", async () => {
    prismaMock.application.findUnique.mockResolvedValue({
      id: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
    });

    await adminUpdateDecision(client, "app-1", {
      decision: null,
      decisionReasonId: null,
      decisionNote: null,
      decisionSalary: null,
      decisionContractType: null,
      decisionDailyRate: null,
      decisionDurationMonths: null,
    });

    expect(prismaMock.application.update).toHaveBeenCalledWith({
      where: { id: "app-1" },
      data: {
        decision: null,
        decisionReasonId: null,
        decisionNote: null,
        decisionSalary: null,
        decisionContractType: null,
        decisionDailyRate: null,
        decisionDurationMonths: null,
        decidedBy: null,
        decidedAt: null,
        stage: "in_phases",
        stageChangedAt: expect.any(Date),
      },
    });
  });

  it("records a decision and moves the stage", async () => {
    prismaMock.application.findUnique.mockResolvedValue({
      id: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
    });

    await adminUpdateDecision(client, "app-1", {
      decision: "engaged",
      decisionReasonId: null,
      decisionNote: "Nota",
      decisionSalary: null,
      decisionContractType: null,
      decisionDailyRate: 450,
      decisionDurationMonths: 6,
    });

    expect(prismaMock.application.update).toHaveBeenCalledWith({
      where: { id: "app-1" },
      data: {
        decision: "engaged",
        decisionReasonId: null,
        decisionNote: "Nota",
        decisionSalary: null,
        decisionContractType: null,
        decisionDailyRate: 450,
        decisionDurationMonths: 6,
        stage: "engaged",
        stageChangedAt: expect.any(Date),
      },
    });
  });
});

describe("exercises and questions", () => {
  it("refuses unknown exercise or question", async () => {
    prismaMock.exercise.findUnique.mockResolvedValue(null);
    prismaMock.question.findUnique.mockResolvedValue(null);
    await expect(
      adminUpdateExercise(client, "exercise-1", { title: "Test", timeLimit: null }),
    ).rejects.toThrow("Elemento non trovato");
    await expect(adminDeleteExercise(client, "exercise-1")).rejects.toThrow(
      "Elemento non trovato",
    );
    await expect(adminDeleteQuestion(client, "q-1")).rejects.toThrow(
      "Elemento non trovato",
    );
  });

  it("updates and deletes an exercise", async () => {
    prismaMock.exercise.findUnique.mockResolvedValue({
      id: "exercise-1",
      positionId: "pos-1",
    });
    expect(
      await adminUpdateExercise(client, "exercise-1", { title: "Test", timeLimit: 30 }),
    ).toEqual({ exerciseId: "exercise-1", positionId: "pos-1" });
    expect(prismaMock.exercise.update).toHaveBeenCalledWith({
      where: { id: "exercise-1" },
      data: { title: "Test", timeLimit: 30 },
    });
    expect(await adminDeleteExercise(client, "exercise-1")).toEqual({
      exerciseId: "exercise-1",
      positionId: "pos-1",
    });
  });

  it("deletes a question and returns its exercises", async () => {
    prismaMock.question.findUnique.mockResolvedValue({
      id: "q-1",
      exerciseQuestions: [{ exerciseId: "exercise-1" }, { exerciseId: "exercise-1" }],
    });
    const result = await adminDeleteQuestion(client, "q-1");
    expect(prismaMock.question.delete).toHaveBeenCalledWith({
      where: { id: "q-1" },
    });
    expect(result).toEqual({ questionId: "q-1", exerciseIds: ["exercise-1"] });
  });
});

describe("sessions and feedbacks", () => {
  it("refuses unknown session or feedback", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(null);
    prismaMock.sessionFeedback.findUnique.mockResolvedValue(null);
    await expect(
      adminUpdateSession(client, "sess-1", {
        scheduledAt: "2026-11-18T10:00:00+01:00",
        durationMinutes: 60,
        meetingUrl: null,
        status: "scheduled",
      }),
    ).rejects.toThrow("Elemento non trovato");
    await expect(adminDeleteSession(client, "sess-1")).rejects.toThrow(
      "Elemento non trovato",
    );
    await expect(
      adminUpdateFeedback(client, "fb-1", {
        notes: null,
        exerciseOutcome: null,
        reopen: false,
      }),
    ).rejects.toThrow("Elemento non trovato");
    await expect(adminDeleteFeedback(client, "fb-1")).rejects.toThrow(
      "Elemento non trovato",
    );
  });

  it("updates a session and refreshes the phase", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRef);
    const result = await adminUpdateSession(client, "sess-1", {
      scheduledAt: "2026-11-18T10:00:00+01:00",
      durationMinutes: 90,
      meetingUrl: "https://example.com/meet",
      status: "completed",
    });
    expect(prismaMock.phaseSession.update).toHaveBeenCalledWith({
      where: { id: "sess-1" },
      data: {
        scheduledAt: new Date("2026-11-18T10:00:00+01:00"),
        durationMinutes: 90,
        meetingUrl: "https://example.com/meet",
        status: "completed",
      },
    });
    expect(createFeedbackDrafts).toHaveBeenCalledWith(client, "sess-1");
    expect(refreshPhaseStatus).toHaveBeenCalledWith(client, "ap-1");
    expect(result.sessionId).toBe("sess-1");
  });

  it("creates no feedback draft for a session that has not started", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRef);
    await adminUpdateSession(client, "sess-1", {
      scheduledAt: "2026-11-18T10:00:00+01:00",
      durationMinutes: 90,
      meetingUrl: null,
      status: "cancelled",
    });
    expect(createFeedbackDrafts).not.toHaveBeenCalled();
    expect(refreshPhaseStatus).toHaveBeenCalledWith(client, "ap-1");
  });

  it("deletes a session", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRef);
    const result = await adminDeleteSession(client, "sess-1");
    expect(prismaMock.phaseSession.delete).toHaveBeenCalledWith({
      where: { id: "sess-1" },
    });
    expect(refreshPhaseStatus).toHaveBeenCalledWith(client, "ap-1");
    expect(result).toMatchObject({ sessionId: "sess-1", applicationId: "app-1" });
  });

  it("updates a feedback; reopening returns it to draft", async () => {
    prismaMock.sessionFeedback.findUnique.mockResolvedValue(feedbackRef);
    const result = await adminUpdateFeedback(client, "fb-1", {
      notes: "Nota",
      exerciseOutcome: "partial",
      reopen: true,
    });
    expect(prismaMock.sessionFeedback.update).toHaveBeenCalledWith({
      where: { id: "fb-1" },
      data: {
        notes: "Nota",
        exerciseOutcome: "partial",
        status: "draft",
        submittedAt: null,
      },
    });
    expect(refreshPhaseStatus).toHaveBeenCalledWith(client, "ap-1");
    expect(result.feedbackId).toBe("fb-1");
  });

  it("updates a feedback without reopening", async () => {
    prismaMock.sessionFeedback.findUnique.mockResolvedValue(feedbackRef);
    await adminUpdateFeedback(client, "fb-1", {
      notes: "Nota",
      exerciseOutcome: "positive",
      reopen: false,
    });
    expect(prismaMock.sessionFeedback.update).toHaveBeenCalledWith({
      where: { id: "fb-1" },
      data: { notes: "Nota", exerciseOutcome: "positive" },
    });
  });

  it("deletes a feedback and refreshes the phase", async () => {
    prismaMock.sessionFeedback.findUnique.mockResolvedValue(feedbackRef);
    const result = await adminDeleteFeedback(client, "fb-1");
    expect(prismaMock.sessionFeedback.delete).toHaveBeenCalledWith({
      where: { id: "fb-1" },
    });
    expect(createFeedbackDrafts).toHaveBeenCalledWith(client, "sess-1");
    expect(refreshPhaseStatus).toHaveBeenCalledWith(client, "ap-1");
    expect(result).toMatchObject({ feedbackId: "fb-1", sessionId: "sess-1" });
  });
});
