import { beforeEach, describe, expect, it, vi } from "vitest";

const data = vi.hoisted(() => ({
  getActionCenterForUser: vi.fn(),
  getApplicationsByPosition: vi.fn(),
  getApplicationFor: vi.fn(),
  getCandidatePickerOptions: vi.fn(),
  getPathTemplates: vi.fn(),
  getPositionById: vi.fn(),
  getPositions: vi.fn(),
  getPositionPhases: vi.fn(),
  getPositionFieldOptions: vi.fn(),
  getAgendaSessions: vi.fn(),
  getSessionPreparationFor: vi.fn(),
  getSelectableUsers: vi.fn(),
  loadCandidateCvText: vi.fn(),
}));

vi.mock("@/lib/data/applications", () => ({
  getActionCenterForUser: data.getActionCenterForUser,
  getApplicationsByPosition: data.getApplicationsByPosition,
  getApplicationFor: data.getApplicationFor,
}));
vi.mock("@/lib/data/candidates", () => ({
  getCandidatePickerOptions: data.getCandidatePickerOptions,
}));
vi.mock("@/lib/data/path-templates", () => ({
  getPathTemplates: data.getPathTemplates,
}));
vi.mock("@/lib/data/positions", () => ({
  getPositionById: data.getPositionById,
  getPositions: data.getPositions,
}));
vi.mock("@/lib/data/position-phases", () => ({
  getPositionPhases: data.getPositionPhases,
}));
vi.mock("@/lib/data/reference-data", () => ({
  getPositionFieldOptions: data.getPositionFieldOptions,
}));
vi.mock("@/lib/data/sessions", () => ({
  getAgendaSessions: data.getAgendaSessions,
  getSessionPreparationFor: data.getSessionPreparationFor,
}));
vi.mock("@/lib/data/users", () => ({
  getSelectableUsers: data.getSelectableUsers,
}));
vi.mock("@/lib/assistant/cv", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/assistant/cv")>()),
  loadCandidateCvText: data.loadCandidateCvText,
}));

import {
  buildAssistantDbTools,
  DB_READ_TOOL_NAMES,
} from "@/lib/assistant/db-tools";
import { applicationFor, viewerOf } from "@/lib/services/visibility";

const owner = { id: "user-owner", actor: "owner" } as const;
const interviewer = { id: "user-int", actor: "interviewer" } as const;

async function execute(
  name: string,
  user: typeof owner | typeof interviewer,
  input: unknown,
) {
  const definition = buildAssistantDbTools(user)[name];
  const result = await definition.execute!(input as never, {
    toolCallId: "test",
    context: {},
    messages: [],
  });
  return result as {
    summary: string;
    data: unknown;
    queues?: unknown[];
    error?: string;
  };
}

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
    expect(Array.from(DB_READ_TOOL_NAMES)).toEqual([
      "action_center",
      "list_positions",
      "get_position",
      "get_application",
      "list_sessions",
      "get_session",
      "search_candidates",
      "list_users",
      "list_path_templates",
      "list_reference_data",
    ]);
    expect(Object.keys(buildAssistantDbTools(owner))).toEqual([
      ...DB_READ_TOOL_NAMES,
    ]);
  });
});

describe("action_center", () => {
  it("reads the queues of the signed-in user's own actor", async () => {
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

    const result = await execute("action_center", interviewer, {});

    expect(data.getActionCenterForUser).toHaveBeenCalledWith(interviewer);
    expect(result.queues).toEqual([
      {
        title: "Fasi da preparare",
        count: 1,
        items: [
          {
            title: "Tecnico",
            meta: "Backend",
            path: "/dashboard/positions/pos-1/phases/ph-1",
          },
        ],
      },
    ]);
    expect(result.summary).toContain("Fasi da preparare: 1");
  });

  it("says in one line when nothing waits", async () => {
    data.getActionCenterForUser.mockResolvedValue({
      actor: "owner",
      data: emptyQueues,
    });
    const result = await execute("action_center", owner, {});
    expect(result.summary).toContain("Nessuna azione in attesa (Responsabile)");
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

    const result = await execute("list_positions", owner, {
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
    expect(result.summary).toBe("Backend (open, 3 candidati)");
    expect(result.data).toMatchObject({
      positions: [
        expect.objectContaining({ id: "pos-1", applicationsCount: 3 }),
      ],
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

    const result = await execute("list_positions", owner, {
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
    expect(result.data).toMatchObject({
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
      execute("get_position", owner, { positionId: "pos-1" }),
    ).resolves.toEqual({ error: "Posizione non trovata" });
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
        currentPhase: {
          applicationPhaseId: "ap-1",
          positionPhaseId: "ph-1",
          status: "pending",
        },
        finalPending: false,
        doNotContact: false,
        createdAt: new Date(),
      },
    ]);
    const result = await execute("get_position", owner, {
      positionId: "pos-1",
    });

    expect(result.summary).toContain(
      "- Tecnico (positionPhaseId ph-1): da preparare",
    );
    expect(result.data).toMatchObject({
      position: { path: "/dashboard/positions/pos-1" },
      phases: [{ positionPhaseId: "ph-1", prepared: false }],
      applications: [{ applicationId: "app-1", stage: "in_phases" }],
    });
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

    const result = await execute("get_position", interviewer, {
      positionId: "pos-1",
    });
    const structured = result.data as {
      applications: Record<string, unknown>[];
    };

    expect(structured.applications).toEqual([]);
    expect(data.getApplicationsByPosition).not.toHaveBeenCalled();

    const asOwner = await execute("get_position", owner, {
      positionId: "pos-1",
    });
    const ownerView = asOwner.data as { applications: { stage?: string }[] };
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
  triage: {
    reasonId: null,
    reason: null,
    note: "Profilo forte",
    triagedAt: null,
    triagedByName: null,
  },
  resumeEvaluation: {
    id: "ev-1",
    fitScore: 8,
    strengths: ["Node.js"],
    weaknesses: [],
    evaluation: "Ottimo",
  },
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
          submittedBy: [],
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
          exerciseAttempt: {
            id: "as-1",
            status: "completed",
            exerciseScore: 80,
          },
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
          submittedBy: [],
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
    data.getApplicationFor.mockResolvedValue(null);
    await expect(
      execute("get_application", owner, {
        applicationId: "app-1",
        includeCv: false,
      }),
    ).resolves.toEqual({ error: "Candidatura non trovata" });
  });

  it("gives the responsible the story without scores, decision or CV URL", async () => {
    data.getApplicationFor.mockImplementation((_, viewer) =>
      applicationFor(detail as never, viewer),
    );

    const result = await execute("get_application", owner, {
      applicationId: "app-1",
      includeCv: false,
    });
    const json = JSON.stringify(result.data);

    expect(result.summary).toContain("Elena Ricci · Backend · In fase");
    expect(json).toContain("Comunicativa");
    expect(result.data).toMatchObject({ application: { stage: "In fase" } });
    expect(json).not.toContain("fitScore");
    expect(json).not.toContain("exerciseScore");
    expect(json).not.toContain("Ottima motivazione");
    expect(json).not.toContain("resumes/cand-1");
    expect(data.loadCandidateCvText).not.toHaveBeenCalled();
  });

  it("denies an unrelated interviewer before retrieving the CV", async () => {
    data.getApplicationFor.mockResolvedValue(null);
    await expect(
      execute("get_application", interviewer, {
        applicationId: "app-1",
        includeCv: true,
      }),
    ).resolves.toEqual({ error: "Candidatura non trovata" });
    expect(data.loadCandidateCvText).not.toHaveBeenCalled();
  });

  it("gives an interviewer only the path and their own sessions", async () => {
    data.getApplicationFor.mockImplementation((_, viewer) =>
      applicationFor(detail as never, viewer),
    );

    const result = await execute("get_application", interviewer, {
      applicationId: "app-1",
      includeCv: false,
    });
    expect(data.getApplicationFor).toHaveBeenCalledWith(
      "app-1",
      viewerOf(interviewer),
    );
    const structured = result.data as {
      application: { mySessions: { sessionId: string }[] };
    };
    const json = JSON.stringify(structured.application);

    expect(
      structured.application.mySessions.map((row) => row.sessionId),
    ).toEqual(["sess-2"]);
    expect(json).not.toContain("Comunicativa");
    expect(json).not.toContain("Profilo forte");
    expect(json).not.toContain("45000");
    expect(json).not.toContain("Avanti");
    expect(structured.application).not.toHaveProperty("stage");
    expect(result.summary).not.toContain("In fase");
  });

  it("delimits the CV as candidate data when asked", async () => {
    data.getApplicationFor.mockImplementation((_, viewer) =>
      applicationFor(detail as never, viewer),
    );
    data.loadCandidateCvText.mockResolvedValue("Sviluppatrice Node.js");

    const result = await execute("get_application", owner, {
      applicationId: "app-1",
      includeCv: true,
    });
    const application = (result.data as { application: { cv: string } })
      .application;

    expect(data.loadCandidateCvText).toHaveBeenCalledWith("cand-1");
    expect(application.cv).toContain("<cv>\nSviluppatrice Node.js\n</cv>");
  });
});

describe("list_sessions", () => {
  const row = (
    id: string,
    iso: string,
    userId: string,
    applicationId = "app-1",
  ) => ({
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

    const result = await execute("list_sessions", interviewer, {
      from: "2026-11-17T00:00:00.000Z",
      to: "2026-11-20T00:00:00.000Z",
      mineOnly: true,
    });

    expect(result.data).toEqual({
      sessions: [expect.objectContaining({ sessionId: "s1" })],
    });
  });

  it("only lists an interviewer's own panels even without a filter", async () => {
    data.getAgendaSessions.mockResolvedValue([
      row("s1", "2026-11-18T10:00:00.000Z", "user-int"),
      row("s2", "2026-11-25T10:00:00.000Z", "user-2"),
    ]);
    const result = await execute("list_sessions", interviewer, {
      mineOnly: false,
    });
    expect(result.data).toEqual({
      sessions: [expect.objectContaining({ sessionId: "s1" })],
    });
  });

  it("filters by application", async () => {
    data.getAgendaSessions.mockResolvedValue([
      row("s1", "2026-11-18T10:00:00.000Z", "user-int", "app-1"),
      row("s2", "2026-11-25T10:00:00.000Z", "user-2", "app-2"),
    ]);
    const result = await execute("list_sessions", owner, {
      applicationId: "app-2",
      mineOnly: false,
    });
    expect(result.data).toEqual({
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
  candidate: {
    id: "cand-1",
    firstName: "Elena",
    lastName: "Ricci",
    resumeUrl: "https://cdn.example.com/resumes/cand-1/1.pdf",
  },
  applicationForm: { email: "elena@example.com" },
  position: { id: "pos-1", title: "Backend", engagementType: "internal" },
  phase: { id: "ph-2", name: "Tecnico", type: "technical" },
  interviewers: [{ userId: "user-int", name: "Marco" }],
  checklist: [{ id: "i1", text: "Conosce gli stream", order: 1 }],
  questions: [{ id: "i2", text: "Come gestisci il backpressure?", order: 2 }],
  personalizedQuestions: [
    {
      id: "q1",
      text: "Raccontami il progetto X",
      order: 0,
      origin: "cv",
      sourceRef: "Progetto X",
    },
  ],
  exercise: null,
};

describe("get_session", () => {
  it("refuses an unknown session", async () => {
    data.getSessionPreparationFor.mockResolvedValue(null);
    await expect(
      execute("get_session", interviewer, {
        sessionId: "sess-1",
        includeCv: false,
      }),
    ).resolves.toEqual({ error: "Sessione non trovata" });
  });

  it("returns what the session page shows, never the CV URL", async () => {
    data.getSessionPreparationFor.mockResolvedValue(sessionPreparation);

    const result = await execute("get_session", interviewer, {
      sessionId: "sess-2",
      includeCv: false,
    });
    const session = (result.data as { session: Record<string, unknown> })
      .session;

    expect(data.getSessionPreparationFor).toHaveBeenCalledWith(
      "sess-2",
      viewerOf(interviewer),
    );
    expect(session).toMatchObject({
      editableQuestions: true,
      checklist: ["Conosce gli stream"],
      phaseQuestions: ["Come gestisci il backpressure?"],
      personalizedQuestions: [
        {
          text: "Raccontami il progetto X",
          origin: "cv",
          originLabel: "CV",
          sourceRef: "Progetto X",
        },
      ],
    });
    expect(JSON.stringify(session)).not.toContain("resumes/cand-1");
  });

  it("adds the delimited CV when asked", async () => {
    data.getSessionPreparationFor.mockResolvedValue(sessionPreparation);
    data.loadCandidateCvText.mockResolvedValue(null);

    const result = await execute("get_session", interviewer, {
      sessionId: "sess-2",
      includeCv: true,
    });
    const session = (result.data as { session: { cv: string } }).session;

    expect(session.cv).toBe("CV non disponibile o non leggibile.");
  });
});

describe("search_candidates", () => {
  const candidates = [
    {
      id: "cand-1",
      firstName: "Mario",
      lastName: "Rossi",
      email: "mario@example.com",
      doNotContact: true,
      createdAt: new Date("2026-11-01T00:00:00Z"),
      applications: [
        { positionId: "pos-1", positionTitle: "Backend", stage: "in_phases" },
      ],
    },
    {
      id: "cand-2",
      firstName: "Elena",
      lastName: "Ricci",
      email: "elena@example.com",
      doNotContact: false,
      createdAt: new Date("2026-11-02T00:00:00Z"),
      applications: [],
    },
  ];

  it("denies interviewers before querying the candidate pool", async () => {
    const result = await execute("search_candidates", interviewer, {
      search: "Mario",
    });
    expect(result).toEqual({ error: "Accesso non disponibile" });
    expect(data.getCandidatePickerOptions).not.toHaveBeenCalled();
  });

  it("matches full names across tokens without leaking email", async () => {
    data.getCandidatePickerOptions.mockResolvedValue(candidates);
    const result = await execute("search_candidates", owner, {
      search: "Rossi Mario",
    });
    const json = JSON.stringify(result);

    expect(result.summary).toContain("Mario Rossi [Non ricontattare]");
    expect(result.data).toMatchObject({
      totalCount: 1,
      candidates: [
        expect.objectContaining({
          candidateId: "cand-1",
          name: "Mario Rossi",
          doNotContact: true,
        }),
      ],
    });
    expect(json).not.toContain("mario@example.com");
  });
});

describe("list_users", () => {
  it("filters active users by actor and name", async () => {
    data.getSelectableUsers.mockResolvedValue([
      { id: "u1", name: "Giulia Bianchi", actor: "interviewer" },
      { id: "u2", name: "Giulia Verdi", actor: "owner" },
    ]);

    const result = await execute("list_users", owner, {
      actor: "interviewer",
      search: "giulia",
    });

    expect(result.summary).toContain("Giulia Bianchi (Intervistatore)");
    expect(result.data).toEqual({
      totalCount: 1,
      users: [
        {
          userId: "u1",
          name: "Giulia Bianchi",
          actor: "interviewer",
          actorLabel: "Intervistatore",
        },
      ],
    });
  });
});

describe("list_path_templates", () => {
  it("lists templates with their ordered phases", async () => {
    data.getPathTemplates.mockResolvedValue([
      {
        id: "tpl-1",
        name: "Assunzione standard",
        description: null,
        phases: [
          { id: "p1", name: "Conoscitivo", type: "screening", order: 1 },
          { id: "p2", name: "Tecnico", type: "technical", order: 2 },
        ],
      },
    ]);

    const result = await execute("list_path_templates", owner, {});
    expect(result.summary).toContain("Assunzione standard (pathTemplateId tpl-1)");
    expect(result.data).toMatchObject({
      templates: [expect.objectContaining({ pathTemplateId: "tpl-1" })],
    });
  });
});

describe("list_reference_data", () => {
  it("returns reference lists and filters skills by search", async () => {
    data.getPositionFieldOptions.mockResolvedValue({
      allSkills: [
        { label: "React", value: "React", category: "Framework" },
        { label: "PostgreSQL", value: "PostgreSQL", category: "Database" },
      ],
      allSoftSkills: [{ label: "Comunicazione", value: "Comunicazione" }],
      experienceLevels: ["Mid", "Senior"],
      contractTypes: ["Tempo indeterminato"],
    });

    const result = await execute("list_reference_data", owner, {
      search: "react",
    });
    expect(result.data).toEqual({
      experienceLevels: ["Mid", "Senior"],
      contractTypes: ["Tempo indeterminato"],
      skills: ["React"],
      softSkills: [],
    });
  });
});
