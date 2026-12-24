import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  applicationPhase: { findUnique: vi.fn() },
  user: { findMany: vi.fn() },
  phaseSession: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  },
  sessionFeedback: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  },
  exerciseAttempt: { findUnique: vi.fn() },
}));

vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver(prismaMock),
}));

import {
  getAdminFeedbackDetail,
  getAdminFeedbacks,
  getAdminSessionDetail,
  getAdminSessions,
  getAgendaSessions,
  getInterviewerSessionsInPhase,
  getSchedulingData,
  getSessionFeedbackPage,
  getSessionLive,
  getSessionPreparation,
  hasSubmittedFeedback,
} from "@/lib/data/sessions";

const when = new Date("2026-11-18T10:00:00.000Z");

const sessionRow = (overrides: Record<string, unknown> = {}) => ({
  id: "sess-1",
  status: "scheduled",
  scheduledAt: when,
  durationMinutes: 60,
  meetingUrl: "https://example.com/meet",
  sequence: 0,
  interviewers: [{ userId: "user-1", user: { name: "Marco Rossi" } }],
  questions: [
    {
      id: "q-1",
      text: "Domanda personalizzata",
      order: 0,
      origin: "cv",
      sourceRef: "CV",
    },
  ],
  applicationPhase: {
    applicationId: "app-1",
    positionPhase: {
      name: "Tecnico",
      type: "technical",
      preparation: {
        items: [
          { id: "pi-1", kind: "checklist", text: "Verifica il CV", order: 0 },
          { id: "pi-2", kind: "question", text: "Racconta un progetto", order: 1 },
        ],
      },
      exercises: [
        {
          id: "exercise-1",
          title: "Esercizio tecnico",
          timeLimit: 30,
          exerciseQuestions: Array.from({ length: 3 }, () => ({
            question: { type: "open_question" },
          })),
        },
      ],
    },
    application: {
      candidate: {
        firstName: "Elena",
        lastName: "Ricci",
        resumeUrl: "cand-1/cv.pdf",
        email: "elena@example.com",
      },
      position: {
        id: "pos-1",
        title: "Backend",
        engagementType: "internal",
        owner: { id: "user-owner", name: "Anna Conti" },
      },
    },
  },
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getSchedulingData", () => {
  it("returns null for an unknown application phase", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue(null);
    expect(await getSchedulingData("ap-1")).toBeNull();
  });

  it("maps the phase, the prepared state and the active session", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue({
      id: "ap-1",
      applicationId: "app-1",
      positionPhaseId: "phase-1",
      application: {
        candidate: { firstName: "Elena", lastName: "Ricci" },
        position: { id: "pos-1", title: "Backend" },
      },
      positionPhase: {
        name: "Tecnico",
        preparation: {
          items: [{ id: "pi-1" }],
          interviewers: [{ userId: "user-1" }],
        },
      },
      sessions: [{ id: "sess-1" }],
    });
    prismaMock.user.findMany.mockResolvedValue([
      { id: "user-1", name: "Marco Rossi", email: "marco@example.com" },
    ]);

    const result = await getSchedulingData("ap-1");

    expect(result).toMatchObject({
      applicationPhaseId: "ap-1",
      applicationId: "app-1",
      candidateName: "Elena Ricci",
      positionTitle: "Backend",
      phaseName: "Tecnico",
      positionId: "pos-1",
      positionPhaseId: "phase-1",
      isPrepared: true,
      defaultInterviewerIds: ["user-1"],
      hasActiveSession: true,
      activeSessionId: "sess-1",
    });
  });

  it("offers every user not banned, by name (the responsible can interview)", async () => {
    prismaMock.applicationPhase.findUnique.mockResolvedValue({
      id: "ap-1",
      applicationId: "app-1",
      positionPhaseId: "phase-1",
      application: {
        candidate: { firstName: "Elena", lastName: "Ricci" },
        position: { id: "pos-1", title: "Backend" },
      },
      positionPhase: { name: "Tecnico", preparation: null },
      sessions: [],
    });
    prismaMock.user.findMany.mockResolvedValue([]);

    const result = await getSchedulingData("ap-1");

    expect(prismaMock.user.findMany).toHaveBeenCalledWith({
      where: { banned: false },
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true },
    });
    expect(result).toMatchObject({
      isPrepared: false,
      defaultInterviewerIds: [],
      hasActiveSession: false,
      activeSessionId: null,
    });
  });
});

describe("getSessionPreparation", () => {
  it("returns null for an unknown session", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(null);
    expect(await getSessionPreparation("missing")).toBeNull();
  });

  it("splits the preparation into checklist and questions and reads the exercise", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());

    const result = await getSessionPreparation("sess-1");

    expect(result).toMatchObject({
      id: "sess-1",
      status: "scheduled",
      durationMinutes: 60,
      candidate: {
        firstName: "Elena",
        lastName: "Ricci",
        resumeUrl: "cand-1/cv.pdf",
      },
      applicationForm: { email: "elena@example.com" },
      position: {
        id: "pos-1",
        title: "Backend",
        engagementType: "internal",
        owner: { id: "user-owner", name: "Anna Conti" },
      },
      phase: { name: "Tecnico", type: "technical" },
      checklist: [{ id: "pi-1", text: "Verifica il CV", order: 0 }],
      questions: [{ id: "pi-2", text: "Racconta un progetto", order: 1 }],
      personalizedQuestions: [
        {
          id: "q-1",
          text: "Domanda personalizzata",
          order: 0,
          origin: "cv",
          sourceRef: "CV",
        },
      ],
      exercise: {
        exerciseId: "exercise-1",
        title: "Esercizio tecnico",
        timeLimit: 30,
        questionCount: 3,
      },
      interviewers: [{ userId: "user-1", name: "Marco Rossi" }],
    });
  });

  it("has no exercise when the phase has none", async () => {
    const row = sessionRow();
    row.applicationPhase.positionPhase.exercises = [];
    prismaMock.phaseSession.findUnique.mockResolvedValue(row);
    const result = await getSessionPreparation("sess-1");
    expect(result?.exercise).toBeNull();
  });
});

const INTERVIEWER = { userId: "user-1", actor: "interviewer" } as const;

describe("getSessionLive", () => {
  it("returns null for an unknown session", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(null);
    expect(await getSessionLive("missing", INTERVIEWER)).toBeNull();
  });

  it("reads the viewer's own draft and hides other feedbacks until submission", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());
    prismaMock.sessionFeedback.findUnique.mockResolvedValue({
      id: "fb-1",
      status: "draft",
      notes: "Nota",
      exerciseOutcome: null,
      practicalInfo: null,
      items: [
        {
          id: "item-1",
          source: "phase",
          kind: "checklist",
          text: "Verifica il CV",
          order: 0,
          checked: true,
          note: null,
        },
      ],
    });
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue(null);

    const result = await getSessionLive("sess-1", INTERVIEWER);

    expect(result?.myFeedback).toMatchObject({ id: "fb-1", status: "draft" });
    expect(result?.otherFeedbacks).toEqual([]);
    expect(result?.isInterviewer).toBe(true);
    expect(prismaMock.sessionFeedback.findMany).not.toHaveBeenCalled();
  });

  it("shows the submitted feedbacks of the others with their real submission time", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());
    prismaMock.sessionFeedback.findUnique.mockResolvedValue({
      id: "fb-1",
      status: "submitted",
      notes: null,
      exerciseOutcome: null,
      practicalInfo: null,
      items: [],
    });
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue(null);
    prismaMock.sessionFeedback.findMany.mockResolvedValue([
      {
        interviewerId: "user-2",
        notes: "Riscontro",
        exerciseOutcome: "positive",
        practicalInfo: null,
        exerciseScores: { q1: { score: 7, strengths: [], weaknesses: [] } },
        exerciseScore: 70,
        submittedAt: when,
        interviewer: { name: "Giulia Bianchi" },
        items: [{ text: "Voce", kind: "checklist", checked: true, note: null }],
      },
      {
        interviewerId: "user-3",
        notes: "Senza ora",
        exerciseOutcome: null,
        practicalInfo: null,
        submittedAt: null,
        interviewer: { name: "Altro" },
        items: [],
      },
    ]);

    const result = await getSessionLive("sess-1", INTERVIEWER);

    expect(result?.otherFeedbacks).toEqual([
      {
        interviewerId: "user-2",
        interviewerName: "Giulia Bianchi",
        submittedAt: when,
        notes: "Riscontro",
        exerciseOutcome: "positive",
        practicalInfo: null,
        exerciseScores: { q1: { score: 7, strengths: [], weaknesses: [] } },
        exerciseScore: 70,
        items: [{ text: "Voce", kind: "checklist", checked: true, note: null }],
      },
    ]);
  });

  it("marks a viewer outside the panel", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());
    prismaMock.sessionFeedback.findUnique.mockResolvedValue(null);
    // A responsible off the panel reads the submitted feedback as it arrives
    prismaMock.sessionFeedback.findMany.mockResolvedValue([]);
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue(null);

    const result = await getSessionLive("sess-1", { userId: "other-user", actor: "owner" });

    expect(result?.isInterviewer).toBe(false);
  });
});

describe("hasSubmittedFeedback", () => {
  it("returns false without a user id", async () => {
    expect(await hasSubmittedFeedback("sess-1", "")).toBe(false);
    expect(prismaMock.sessionFeedback.findUnique).not.toHaveBeenCalled();
  });

  it("returns true only when the feedback status is submitted", async () => {
    prismaMock.sessionFeedback.findUnique.mockResolvedValueOnce({
      status: "submitted",
    });
    expect(await hasSubmittedFeedback("sess-1", "user-1")).toBe(true);

    prismaMock.sessionFeedback.findUnique.mockResolvedValueOnce({
      status: "draft",
    });
    expect(await hasSubmittedFeedback("sess-1", "user-1")).toBe(false);
  });
});

describe("getInterviewerSessionsInPhase", () => {
  it("returns only the interviewer's sessions in that phase", async () => {
    prismaMock.phaseSession.findMany.mockResolvedValue([
      {
        id: "sess-1",
        status: "scheduled",
        scheduledAt: when,
        applicationPhase: {
          application: {
            candidate: { firstName: "Elena", lastName: "Ricci" },
          },
        },
      },
    ]);

    const rows = await getInterviewerSessionsInPhase("phase-1", "user-1");
    expect(rows).toEqual([
      {
        id: "sess-1",
        status: "scheduled",
        scheduledAt: when,
        candidateName: "Elena Ricci",
      },
    ]);
  });
});

describe("getSessionLive extra", () => {

  it("maps the exercise attempt of the session", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());
    prismaMock.sessionFeedback.findUnique.mockResolvedValue(null);
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue({
      id: "ass-1",
      token: "token-1",
      status: "in_progress",
      answers: { q1: 1 },
      exercise: { exerciseQuestions: [] },
      evaluation: null,
    });

    const result = await getSessionLive("sess-1", INTERVIEWER);

    expect(result?.exerciseAttempt).toMatchObject({
      id: "ass-1",
      token: "token-1",
      status: "in_progress",
      answers: { q1: 1 },
      evaluation: null,
    });
  });
});

describe("getSessionFeedbackPage", () => {
  it("returns the same read as the live page", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(null);
    expect(await getSessionFeedbackPage("missing", INTERVIEWER)).toBeNull();
  });
});

describe("getAgendaSessions", () => {
  it("maps the scheduled sessions of open applications", async () => {
    prismaMock.phaseSession.findMany.mockResolvedValue([
      {
        id: "sess-1",
        scheduledAt: when,
        durationMinutes: 60,
        status: "scheduled",
        meetingUrl: null,
        interviewers: [{ userId: "user-1", user: { name: "Marco Rossi" } }],
        applicationPhase: {
          positionPhase: { name: "Tecnico" },
          application: {
            candidate: { firstName: "Elena", lastName: "Ricci" },
            position: {
              title: "Backend",
              ownerId: "user-owner",
              owner: { name: "Anna Conti" },
            },
          },
        },
      },
    ]);

    const result = await getAgendaSessions();

    expect(prismaMock.phaseSession.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: { in: ["scheduled", "in_progress"] },
          applicationPhase: {
            application: { stage: { notIn: ["hired", "engaged", "rejected"] } },
          },
        },
        orderBy: { scheduledAt: "asc" },
      }),
    );
    expect(result).toEqual([
      {
        sessionId: "sess-1",
        scheduledAt: when,
        durationMinutes: 60,
        status: "scheduled",
        meetingUrl: null,
        candidateName: "Elena Ricci",
        positionTitle: "Backend",
        phaseName: "Tecnico",
        ownerId: "user-owner",
        ownerName: "Anna Conti",
        interviewers: [{ userId: "user-1", name: "Marco Rossi" }],
      },
    ]);
  });
});

describe("admin session reads", () => {
  const adminRow = {
    id: "sess-1",
    scheduledAt: when,
    status: "scheduled",
    interviewers: [{ user: { name: "Marco Rossi" } }],
    applicationPhase: {
      applicationId: "app-1",
      positionPhase: { name: "Tecnico" },
      application: {
        candidate: { firstName: "Elena", lastName: "Ricci" },
        position: { title: "Backend" },
      },
    },
  };

  it("lists sessions with search and pagination", async () => {
    prismaMock.phaseSession.findMany.mockResolvedValue([adminRow]);
    prismaMock.phaseSession.count.mockResolvedValue(1);

    const result = await getAdminSessions({ search: " Elena ", page: 1, pageSize: 10 });

    const call = prismaMock.phaseSession.findMany.mock.calls[0][0];
    expect(
      call.where.applicationPhase.application.OR[0].candidate.OR[0],
    ).toEqual({
      firstName: { contains: "Elena", mode: "insensitive" },
    });
    expect(result).toMatchObject({
      totalCount: 1,
      currentPage: 1,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: false,
    });
    expect(result.sessions[0]).toEqual({
      id: "sess-1",
      scheduledAt: when,
      status: "scheduled",
      candidateName: "Elena Ricci",
      positionTitle: "Backend",
      phaseName: "Tecnico",
      interviewerNames: ["Marco Rossi"],
      applicationId: "app-1",
    });
  });

  it("normalizes an invalid page and page size", async () => {
    prismaMock.phaseSession.findMany.mockResolvedValue([]);
    prismaMock.phaseSession.count.mockResolvedValue(0);

    const result = await getAdminSessions({ page: 0, pageSize: -1 });

    expect(result).toMatchObject({ currentPage: 1, totalPages: 1 });
    expect(prismaMock.phaseSession.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 0, take: 10 }),
    );
  });

  it("reads a session detail or null", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue({
      ...adminRow,
      durationMinutes: 60,
      meetingUrl: "https://example.com/meet",
    });
    expect(await getAdminSessionDetail("sess-1")).toMatchObject({
      id: "sess-1",
      durationMinutes: 60,
      meetingUrl: "https://example.com/meet",
    });

    prismaMock.phaseSession.findUnique.mockResolvedValue(null);
    expect(await getAdminSessionDetail("missing")).toBeNull();
  });
});

describe("admin feedback reads", () => {
  const feedbackRow = {
    id: "fb-1",
    status: "submitted",
    submittedAt: when,
    interviewer: { name: "Marco Rossi" },
    session: {
      id: "sess-1",
      applicationPhase: {
        positionPhase: { name: "Tecnico" },
        application: {
          candidate: { firstName: "Elena", lastName: "Ricci" },
          position: { title: "Backend" },
        },
      },
    },
  };

  it("lists feedbacks with pagination", async () => {
    prismaMock.sessionFeedback.findMany.mockResolvedValue([feedbackRow]);
    prismaMock.sessionFeedback.count.mockResolvedValue(1);

    const result = await getAdminFeedbacks({ page: 1, pageSize: 10 });

    expect(result.feedbacks[0]).toEqual({
      id: "fb-1",
      status: "submitted",
      interviewerName: "Marco Rossi",
      candidateName: "Elena Ricci",
      positionTitle: "Backend",
      phaseName: "Tecnico",
      sessionId: "sess-1",
      submittedAt: when,
    });
    expect(result.totalPages).toBe(1);
  });

  it("reads a feedback detail or null", async () => {
    prismaMock.sessionFeedback.findUnique.mockResolvedValue({
      ...feedbackRow,
      notes: "Nota",
      exerciseOutcome: "partial",
    });
    expect(await getAdminFeedbackDetail("fb-1")).toMatchObject({
      id: "fb-1",
      notes: "Nota",
      exerciseOutcome: "partial",
    });

    prismaMock.sessionFeedback.findUnique.mockResolvedValue(null);
    expect(await getAdminFeedbackDetail("missing")).toBeNull();
  });
});
