import { beforeEach, describe, expect, it, vi } from "vitest";

const data = vi.hoisted(() => ({
  getActionCenterForUser: vi.fn(),
  getApplicationsByPosition: vi.fn(),
  getApplicationDetail: vi.fn(),
  getPositionById: vi.fn(),
  getPositions: vi.fn(),
  getPositionPhases: vi.fn(),
  getPhasePreparation: vi.fn(),
  getAgendaSessions: vi.fn(),
  getSessionPreparation: vi.fn(),
  getSchedulingData: vi.fn(),
  loadCandidateCvText: vi.fn(),
}));

vi.mock("@/lib/data/applications", () => ({
  getActionCenterForUser: data.getActionCenterForUser,
  getApplicationsByPosition: data.getApplicationsByPosition,
  getApplicationDetail: data.getApplicationDetail,
  waitingApplicationIds: (result: { data: { triage: { applicationId: string }[] } }) =>
    new Set(result.data.triage.map((row) => row.applicationId)),
}));
vi.mock("@/lib/data/positions", () => ({
  getPositionById: data.getPositionById,
  getPositions: data.getPositions,
}));
vi.mock("@/lib/data/position-phases", () => ({
  getPositionPhases: data.getPositionPhases,
}));
vi.mock("@/lib/data/phase-preparations", () => ({
  getPhasePreparation: data.getPhasePreparation,
}));
vi.mock("@/lib/data/sessions", () => ({
  getAgendaSessions: data.getAgendaSessions,
  getSessionPreparation: data.getSessionPreparation,
  getSchedulingData: data.getSchedulingData,
}));
vi.mock("@/lib/mcp/untrusted", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/mcp/untrusted")>()),
  loadCandidateCvText: data.loadCandidateCvText,
}));

import {
  actionCenterTool,
  getApplicationTool,
  getPhasePreparationTool,
  getPositionTool,
  getSchedulingOptionsTool,
  getSessionTool,
  listPositionsTool,
  listSessionsTool,
  readTools,
} from "@/lib/mcp/tools/read";

const owner = { userId: "user-owner", actorType: "owner" } as never;
const interviewer = { userId: "user-int", actorType: "interviewer" } as never;

const emptyQueues = {
  triage: [],
  readyForDecision: [],
  withoutSession: [],
  phasesToPrepare: [],
  finalDecisions: [],
  upcomingSessions: [],
  feedbackToWrite: [],
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("read tools registry", () => {
  it("lists one read tool per area", () => {
    expect(readTools.map((tool) => tool.name)).toEqual([
      "action_center",
      "list_positions",
      "get_position",
      "get_application",
      "list_sessions",
      "get_session",
      "get_phase_preparation",
      "get_scheduling_options",
    ]);
    expect(readTools.every((tool) => tool.scope === "recruit:read")).toBe(true);
    expect(readTools.every((tool) => tool.readOnly)).toBe(true);
  });
});

describe("action_center", () => {
  it("reads the queues of the token user's own actor", async () => {
    data.getActionCenterForUser.mockResolvedValue({
      actor: "interviewer",
      data: {
        ...emptyQueues,
        phasesToPrepare: [
          {
            positionId: "pos-1",
            positionPhaseId: "ph-1",
            ownerId: "user-owner",
            positionTitle: "Backend",
            phaseName: "Tecnico",
          },
        ],
      },
    });

    const result = await actionCenterTool.handler(interviewer, {});

    expect(data.getActionCenterForUser).toHaveBeenCalledWith(
      { id: "user-int", actor: "interviewer" },
      { now: expect.any(Date) },
    );
    const widget = (result.structured as { widget: { actorLabel: string; queues: { key: string }[] } }).widget;
    expect(widget.actorLabel).toBe("Intervistatore");
    expect(widget.queues.map((queue) => queue.key)).toEqual([
      "phasesToPrepare",
      "feedbackToWrite",
      "upcomingSessions",
    ]);
    expect(result.text).toContain("Fasi da preparare: 1");
    expect(result.auditSummary).toBe(
      "actor=interviewer phasesToPrepare=1 feedbackToWrite=0 upcomingSessions=0",
    );
  });

  it("says in one line when nothing waits", async () => {
    data.getActionCenterForUser.mockResolvedValue({ actor: "owner", data: emptyQueues });
    const result = await actionCenterTool.handler(owner, {});
    expect(result.text).toContain("Nessuna azione in attesa (Responsabile)");
  });
});

describe("list_positions", () => {
  it("lists the titles with their status, candidate counts and the page data", async () => {
    data.getPositions.mockResolvedValue({
      positions: [
        {
          id: "pos-1",
          title: "Backend",
          status: "open",
          experienceLevel: "senior",
          applicationsCount: 3,
        },
      ],
      totalCount: 1,
      currentPage: 1,
      totalPages: 1,
    });

    const result = await listPositionsTool.handler(owner, {
      search: undefined,
      status: "all",
      page: 1,
    });

    expect(data.getPositions).toHaveBeenCalledWith({
      search: undefined,
      status: "all",
      page: 1,
      pageSize: 20,
    });
    expect(result.text).toBe("Backend (open, 3 candidati)");
    expect(result.structured).toMatchObject({
      positions: [expect.objectContaining({ id: "pos-1", applicationsCount: 3 })],
      totalCount: 1,
      currentPage: 1,
    });
  });

  it("filters by ownerId and exposes ownerName/isMine when mineOnly is true", async () => {
    data.getPositions.mockResolvedValue({
      positions: [
        {
          id: "pos-2",
          title: "Frontend",
          status: "open",
          experienceLevel: "senior",
          owner: { id: "user-owner", name: "Paolo Bernardini" },
          applicationsCount: 2,
        },
      ],
      totalCount: 1,
      currentPage: 1,
      totalPages: 1,
    });

    const result = await listPositionsTool.handler(owner, {
      search: undefined,
      status: "open",
      mineOnly: true,
      page: 1,
    });

    expect(data.getPositions).toHaveBeenCalledWith({
      search: undefined,
      status: "open",
      ownerId: "user-owner",
      page: 1,
      pageSize: 20,
    });
    expect(result.structured).toMatchObject({
      positions: [
        expect.objectContaining({
          id: "pos-2",
          ownerName: "Paolo Bernardini",
          isMine: true,
        }),
      ],
    });
  });
});

describe("get_position", () => {
  it("refuses an unknown position", async () => {
    data.getPositionById.mockResolvedValue(null);
    await expect(
      getPositionTool.handler(owner, { positionId: "pos-1" }),
    ).rejects.toThrow("Posizione non trovata");
  });

  it("returns the path with the preparation state and the applications", async () => {
    data.getPositionById.mockResolvedValue({
      id: "pos-1",
      title: "Backend",
      status: "open",
      engagementType: "internal",
      experienceLevel: "senior",
      skills: ["Node.js"],
      softSkills: [],
      contractType: null,
      description: null,
    });
    data.getPositionPhases.mockResolvedValue([
      {
        id: "ph-1",
        positionId: "pos-1",
        name: "Tecnico",
        type: "technical",
        order: 1,
        isPrepared: false,
        checklistCount: 0,
        questionCount: 0,
        interviewerNames: [],
        hasExercise: false,
      },
    ]);
    data.getApplicationsByPosition.mockResolvedValue([
      {
        applicationId: "app-1",
        candidateId: "cand-1",
        candidateName: "Elena Ricci",
        stage: "in_phases",
        currentPhase: { applicationPhaseId: "ap-1", positionPhaseId: "ph-1", status: "pending" },
        finalPending: false,
        doNotContact: false,
        createdAt: new Date(),
      },
    ]);
    data.getActionCenterForUser.mockResolvedValue({ actor: "owner", data: emptyQueues });

    const result = await getPositionTool.handler(owner, { positionId: "pos-1" });

    expect(result.text).toContain("- Tecnico (positionPhaseId ph-1): da preparare");
    expect(result.auditSummary).toBe("position=pos-1 phases=1 applications=1");
    const widget = (result.structured as { widget: { pipeline: { label: string; count: number }[]; phases: { badge?: { label: string } }[] } }).widget;
    expect(widget.pipeline).toEqual([
      { label: "Triage", state: "todo", count: 0 },
      { label: "Tecnico", state: "current", count: 1 },
    ]);
    expect(widget.phases[0].badge).toEqual({ label: "da preparare", tone: "warning" });
  });

  it("keeps the position candidate list out of interviewer tools", async () => {
    data.getPositionById.mockResolvedValue({
      id: "pos-1",
      title: "Backend",
      status: "open",
      engagementType: "internal",
      experienceLevel: "senior",
      skills: [],
      softSkills: [],
      contractType: null,
      description: null,
    });
    data.getPositionPhases.mockResolvedValue([]);
    data.getApplicationsByPosition.mockResolvedValue([
      {
        applicationId: "app-1",
        candidateId: "cand-1",
        candidateName: "Elena Ricci",
        stage: "rejected",
        currentPhase: null,
        finalPending: true,
        doNotContact: false,
        createdAt: new Date(),
      },
    ]);
    data.getActionCenterForUser.mockResolvedValue({ actor: "interviewer", data: emptyQueues });

    const result = await getPositionTool.handler(interviewer, { positionId: "pos-1" });
    const structured = result.structured as {
      applications: Record<string, unknown>[];
      widget: { applications: { badge?: unknown; meta: string }[]; closedCount: number };
    };

    expect(structured.applications).toEqual([]);
    expect(structured.widget.applications).toEqual([]);
    expect(data.getApplicationsByPosition).not.toHaveBeenCalled();
    expect(structured.widget.closedCount).toBe(0);

    const asOwner = await getPositionTool.handler(owner, { positionId: "pos-1" });
    const ownerView = asOwner.structured as { applications: { stage?: string }[] };
    expect(ownerView.applications[0].stage).toBe("rejected");
  });
});

const detail = {
  id: "app-1",
  stage: "in_phases",
  stageChangedAt: new Date("2026-11-20T10:00:00.000Z"),
  createdAt: new Date("2026-11-20T10:00:00.000Z"),
  candidate: {
    id: "cand-1",
    firstName: "Elena",
    lastName: "Ricci",
    email: "elena@example.com",
    resumeUrl: "https://cdn.example.com/resumes/cand-1/1.pdf",
    doNotContact: false,
    doNotContactNote: null,
  },
  position: {
    id: "pos-1",
    title: "Backend",
    engagementType: "internal",
    ownerId: "user-owner",
    ownerName: "Anna Conti",
    status: "open",
  },
  triage: { reasonId: null, reason: null, note: "Profilo forte", triagedAt: null, triagedByName: null },
  resumeEvaluation: { id: "ev-1", fitScore: 8, strengths: ["Node.js"], weaknesses: [], evaluation: "Ottimo" },
  practicalInfo: { expectedCompensation: "45000" },
  phases: [
    {
      applicationPhaseId: "ap-1",
      positionPhaseId: "ph-1",
      name: "Conoscitivo",
      type: "screening",
      order: 1,
      status: "advanced",
      outcome: "advance",
      reason: null,
      reasonId: null,
      note: "Ottima motivazione",
      decidedAt: new Date(),
      isPrepared: true,
      sessions: [
        {
          id: "sess-1",
          status: "completed",
          scheduledAt: new Date("2026-11-21T10:00:00.000Z"),
          meetingUrl: null,
          interviewers: [{ userId: "user-other", name: "Giulia" }],
          exerciseOutcomeSummary: [],
          feedbacks: [
            {
              id: "fb-1",
              interviewerName: "Giulia",
              submittedAt: new Date(),
              notes: "Comunicativa",
              exerciseOutcome: null,
              practicalInfo: null,
              items: [],
            },
          ],
          exerciseAttempt: { id: "as-1", status: "completed", exerciseScore: 80 },
        },
      ],
    },
    {
      applicationPhaseId: "ap-2",
      positionPhaseId: "ph-2",
      name: "Tecnico",
      type: "technical",
      order: 2,
      status: "session_planned",
      outcome: null,
      reason: null,
      reasonId: null,
      note: null,
      decidedAt: null,
      isPrepared: true,
      sessions: [
        {
          id: "sess-2",
          status: "scheduled",
          scheduledAt: new Date("2026-11-30T10:00:00.000Z"),
          meetingUrl: null,
          interviewers: [{ userId: "user-int", name: "Marco" }],
          exerciseOutcomeSummary: [],
          feedbacks: [],
          exerciseAttempt: null,
        },
      ],
    },
  ],
  futurePhases: [],
  decision: null,
};

describe("get_application", () => {
  it("refuses an unknown application", async () => {
    data.getApplicationDetail.mockResolvedValue(null);
    await expect(
      getApplicationTool.handler(owner, { applicationId: "app-1", includeCv: false }),
    ).rejects.toThrow("Candidatura non trovata");
  });

  it("gives the responsible the story without scores, decision or CV URL", async () => {
    data.getApplicationDetail.mockResolvedValue(detail);

    const result = await getApplicationTool.handler(owner, { applicationId: "app-1", includeCv: false });
    const json = JSON.stringify(result.structured);

    expect(result.text).toContain("Elena Ricci · Backend · In fase");
    expect(json).toContain("Comunicativa");
    expect(result.structured).toMatchObject({ application: { stage: "In fase" } });
    expect(json).not.toContain("fitScore");
    expect(json).not.toContain("exerciseScore");
    expect(json).not.toContain("Ottima motivazione");
    expect(json).not.toContain("resumes/cand-1");
    expect(data.loadCandidateCvText).not.toHaveBeenCalled();
  });

  it("denies an unrelated interviewer before retrieving the CV", async () => {
    data.getApplicationDetail.mockResolvedValue({ phases: [] });
    await expect(getApplicationTool.handler(interviewer, {
      applicationId: "app-1", includeCv: true,
    })).rejects.toThrow("Candidatura non trovata");
  });

  it("gives an interviewer only the path and their own sessions", async () => {
    data.getApplicationDetail.mockResolvedValue(detail);

    const result = await getApplicationTool.handler(interviewer, { applicationId: "app-1", includeCv: false });
    const structured = result.structured as {
      application: { mySessions: { sessionId: string }[] };
      widget: { sessions: unknown[]; decisionUrl: string | null };
    };
    const json = JSON.stringify(structured.application);

    expect(structured.application.mySessions.map((row) => row.sessionId)).toEqual(["sess-2"]);
    expect(structured.widget.sessions).toHaveLength(1);
    expect(json).not.toContain("Comunicativa");
    expect(json).not.toContain("Profilo forte");
    expect(json).not.toContain("45000");
    expect(json).not.toContain("Avanti");
    expect(structured.application).not.toHaveProperty("stage");
    expect(result.text).not.toContain("In fase");
    expect(result.auditSummary).toBe("application=app-1 actor=interviewer cv=false");
  });

  it("delimits the CV as candidate data when asked", async () => {
    data.getApplicationDetail.mockResolvedValue(detail);
    data.loadCandidateCvText.mockResolvedValue("Sviluppatrice Node.js");

    const result = await getApplicationTool.handler(owner, { applicationId: "app-1", includeCv: true });
    const application = (result.structured as { application: { cv: string } }).application;

    expect(data.loadCandidateCvText).toHaveBeenCalledWith("cand-1");
    expect(application.cv).toContain("<cv>\nSviluppatrice Node.js\n</cv>");
  });
});

describe("list_sessions", () => {
  const row = (id: string, iso: string, userId: string, applicationId = "app-1") => ({
    sessionId: id,
    applicationId,
    scheduledAt: new Date(iso),
    durationMinutes: 60,
    status: "scheduled",
    meetingUrl: null,
    candidateName: "Elena Ricci",
    positionTitle: "Backend",
    phaseName: "Tecnico",
    ownerId: "user-owner",
    interviewers: [{ userId, name: "Marco" }],
  });

  it("filters by date range and by the viewer's panel", async () => {
    data.getAgendaSessions.mockResolvedValue([
      row("s1", "2026-11-18T10:00:00.000Z", "user-int"),
      row("s2", "2026-11-25T10:00:00.000Z", "user-2"),
    ]);

    const result = await listSessionsTool.handler(interviewer, {
      from: "2026-11-17T00:00:00.000Z",
      to: "2026-11-20T00:00:00.000Z",
      mineOnly: true,
    });

    expect(result.auditSummary).toBe("count=1");
    expect(result.structured).toEqual({
      sessions: [expect.objectContaining({ sessionId: "s1" })],
    });
  });

  it("filters by application", async () => {
    data.getAgendaSessions.mockResolvedValue([
      row("s1", "2026-11-18T10:00:00.000Z", "user-int", "app-1"),
      row("s2", "2026-11-25T10:00:00.000Z", "user-2", "app-2"),
    ]);
    const result = await listSessionsTool.handler(owner, { applicationId: "app-2", mineOnly: false });
    expect(result.structured).toEqual({
      sessions: [expect.objectContaining({ sessionId: "s2" })],
    });
  });
});

const sessionPreparation = {
  id: "sess-2",
  status: "scheduled",
  scheduledAt: new Date("2026-11-30T10:00:00.000Z"),
  durationMinutes: 60,
  meetingUrl: "https://teams.example.com/1",
  sequence: 0,
  candidate: { id: "cand-1", firstName: "Elena", lastName: "Ricci", resumeUrl: "https://cdn.example.com/resumes/cand-1/1.pdf" },
  applicationForm: { email: "elena@example.com" },
  position: { id: "pos-1", title: "Backend", engagementType: "internal" },
  phase: { id: "ph-2", name: "Tecnico", type: "technical" },
  interviewers: [{ userId: "user-int", name: "Marco" }],
  checklist: [{ id: "i1", text: "Conosce gli stream", order: 1 }],
  questions: [{ id: "i2", text: "Come gestisci il backpressure?", order: 2 }],
  personalizedQuestions: [
    { id: "q1", text: "Raccontami il progetto X", order: 0, origin: "cv", sourceRef: "Progetto X" },
  ],
  exercise: null,
};

describe("get_session", () => {
  it("refuses an unknown session", async () => {
    data.getSessionPreparation.mockResolvedValue(null);
    await expect(
      getSessionTool.handler(interviewer, { sessionId: "sess-1", includeCv: false }),
    ).rejects.toThrow("Sessione non trovata");
  });

  it("returns what the session page shows, never the CV URL", async () => {
    data.getSessionPreparation.mockResolvedValue(sessionPreparation);

    const result = await getSessionTool.handler(interviewer, { sessionId: "sess-2", includeCv: false });
    const session = (result.structured as { session: Record<string, unknown> }).session;

    expect(session).toMatchObject({
      editableQuestions: true,
      checklist: ["Conosce gli stream"],
      phaseQuestions: ["Come gestisci il backpressure?"],
      personalizedQuestions: [
        { text: "Raccontami il progetto X", origin: "cv", originLabel: "CV", sourceRef: "Progetto X" },
      ],
    });
    expect(JSON.stringify(session)).not.toContain("resumes/cand-1");
    expect(result.auditSummary).toBe("session=sess-2 cv=false");
  });

  it("adds the delimited CV when asked", async () => {
    data.getSessionPreparation.mockResolvedValue(sessionPreparation);
    data.loadCandidateCvText.mockResolvedValue(null);

    const result = await getSessionTool.handler(interviewer, { sessionId: "sess-2", includeCv: true });
    const session = (result.structured as { session: { cv: string } }).session;

    expect(session.cv).toBe("CV non disponibile o non leggibile.");
  });
});

describe("get_phase_preparation", () => {
  it("refuses an unknown phase", async () => {
    data.getPhasePreparation.mockResolvedValue(null);
    await expect(
      getPhasePreparationTool.handler(owner, { positionPhaseId: "ph-1" }),
    ).rejects.toThrow("Fase non trovata");
  });

  it("is ready with a checklist item and a default interviewer", async () => {
    data.getPhasePreparation.mockResolvedValue({
      positionPhaseId: "ph-1",
      positionId: "pos-1",
      phaseName: "Tecnico",
      phaseType: "technical",
      version: 3,
      items: [
        { id: "i1", kind: "checklist", origin: "manual", text: "Conosce gli stream", order: 1 },
        { id: "i2", kind: "question", origin: "position", text: "Domanda", order: 2 },
      ],
      interviewers: [{ userId: "user-int", name: "Marco" }],
      exercise: null,
    });

    const result = await getPhasePreparationTool.handler(owner, { positionPhaseId: "ph-1" });

    expect(result.structured).toMatchObject({
      preparation: { prepared: true, version: 3, checklist: ["Conosce gli stream"], questions: ["Domanda"] },
    });
    expect(result.text).toContain("Tecnico (Tecnico): pronta.");
  });

  it("is to prepare without a checklist, even with questions and a exercise", async () => {
    data.getPhasePreparation.mockResolvedValue({
      positionPhaseId: "ph-1",
      positionId: "pos-1",
      phaseName: "Tecnico",
      phaseType: "technical",
      version: 1,
      items: [{ id: "i2", kind: "question", origin: "position", text: "Domanda", order: 1 }],
      interviewers: [{ userId: "user-int", name: "Marco" }],
      exercise: { id: "exercise-1", title: "Esercizio Node" },
    });

    const result = await getPhasePreparationTool.handler(owner, { positionPhaseId: "ph-1" });
    expect(result.structured).toMatchObject({ preparation: { prepared: false } });
  });
});

describe("get_scheduling_options", () => {
  it("refuses an unknown application phase", async () => {
    data.getSchedulingData.mockResolvedValue(null);
    await expect(
      getSchedulingOptionsTool.handler(owner, { applicationPhaseId: "ap-1" }),
    ).rejects.toThrow("Fase della candidatura non trovata");
  });

  it("warns about an unprepared phase and names the default interviewers", async () => {
    data.getSchedulingData.mockResolvedValue({
      applicationPhaseId: "ap-2",
      applicationId: "app-1",
      candidateName: "Elena Ricci",
      positionTitle: "Backend",
      phaseName: "Tecnico",
      positionId: "pos-1",
      positionPhaseId: "ph-2",
      isPrepared: false,
      defaultInterviewerIds: ["user-int"],
      interviewerOptions: [{ id: "user-int", name: "Marco", email: "marco@example.com" }],
      hasActiveSession: false,
      activeSessionId: null,
    });

    const result = await getSchedulingOptionsTool.handler(owner, { applicationPhaseId: "ap-2" });

    expect(result.text).toContain("La fase non è ancora preparata");
    expect(result.text).toContain("Intervistatori predefiniti: Marco");
    expect(result.structured).toMatchObject({
      scheduling: {
        defaultInterviewers: [{ userId: "user-int", name: "Marco" }],
        url: expect.stringContaining("/dashboard/applications/app-1/sessions/new?phase=ap-2"),
      },
    });
  });
});
