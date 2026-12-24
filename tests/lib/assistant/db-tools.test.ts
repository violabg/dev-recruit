import { beforeEach, describe, expect, it, vi } from "vitest";

const data = vi.hoisted(() => ({
  getActionCenterForUser: vi.fn(),
  getApplicationsByPosition: vi.fn(),
  getApplicationFor: vi.fn(),
  getFilteredApplications: vi.fn(),
  getCandidatePickerOptions: vi.fn(),
  getCandidateWithDetails: vi.fn(),
  getExercises: vi.fn(),
  getExerciseData: vi.fn(),
  getPathTemplates: vi.fn(),
  getPhasePreparation: vi.fn(),
  getPositionById: vi.fn(),
  getPositions: vi.fn(),
  getPositionPhases: vi.fn(),
  getAllPresets: vi.fn(),
  getActiveReasons: vi.fn(),
  getPositionFieldOptions: vi.fn(),
  getAgendaSessions: vi.fn(),
  getSessionFeedbackPage: vi.fn(),
  getSessionPreparationFor: vi.fn(),
  getSelectableUsers: vi.fn(),
  loadCandidateCvText: vi.fn(),
  getCandidateNotifiedAt: vi.fn(),
  getProposedResume: vi.fn(),
}));

vi.mock("@/lib/data/applications", () => ({
  getActionCenterForUser: data.getActionCenterForUser,
  getApplicationsByPosition: data.getApplicationsByPosition,
  getApplicationFor: data.getApplicationFor,
  getFilteredApplications: data.getFilteredApplications,
}));
vi.mock("@/lib/data/candidates", () => ({
  getCandidatePickerOptions: data.getCandidatePickerOptions,
  getCandidateWithDetails: data.getCandidateWithDetails,
}));
vi.mock("@/lib/data/follow-ups", () => ({
  getCandidateNotifiedAt: data.getCandidateNotifiedAt,
  getProposedResume: data.getProposedResume,
}));
vi.mock("@/lib/data/exercises", () => ({
  getExercises: data.getExercises,
  getExerciseData: data.getExerciseData,
}));
vi.mock("@/lib/data/path-templates", () => ({
  getPathTemplates: data.getPathTemplates,
}));
vi.mock("@/lib/data/phase-preparations", () => ({
  getPhasePreparation: data.getPhasePreparation,
}));
vi.mock("@/lib/data/positions", () => ({
  getPositionById: data.getPositionById,
  getPositions: data.getPositions,
}));
vi.mock("@/lib/data/position-phases", () => ({
  getPositionPhases: data.getPositionPhases,
}));
vi.mock("@/lib/data/presets", () => ({
  getAllPresets: data.getAllPresets,
}));
vi.mock("@/lib/data/reasons", () => ({
  getActiveReasons: data.getActiveReasons,
}));
vi.mock("@/lib/data/reference-data", () => ({
  getPositionFieldOptions: data.getPositionFieldOptions,
}));
vi.mock("@/lib/data/sessions", () => ({
  getAgendaSessions: data.getAgendaSessions,
  getSessionFeedbackPage: data.getSessionFeedbackPage,
  getSessionPreparationFor: data.getSessionPreparationFor,
}));
vi.mock("@/lib/data/users", () => ({
  getSelectableUsers: data.getSelectableUsers,
}));
vi.mock("@/lib/assistant/cv", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/assistant/cv")>()),
  loadCandidateCvText: data.loadCandidateCvText,
}));
vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver({
    phaseSession: {
      findMany: vi.fn(),
    },
  }),
}));

import {
  buildAssistantDbTools,
  DB_READ_TOOL_NAMES,
} from "@/lib/assistant/db-tools";
import { db } from "@/lib/db";
import { delegatesOf } from "@/tests/mocks/memory-db";
import { applicationFor, viewerOf } from "@/lib/services/visibility";

/** What the mocked queries answer, and what they were asked */
const prisma = delegatesOf(db);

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
  data.getCandidateNotifiedAt.mockResolvedValue(null);
  data.getProposedResume.mockResolvedValue(null);
});

describe("read tools registry", () => {
  it("lists one read tool per area", () => {
    expect(Array.from(DB_READ_TOOL_NAMES)).toEqual([
      "action_center",
      "list_positions",
      "get_position",
      "get_phase_preparation",
      "list_applications",
      "get_application",
      "list_sessions",
      "get_session",
      "get_session_feedback",
      "search_candidates",
      "get_candidate",
      "list_exercises",
      "get_exercise",
      "list_presets",
      "list_reasons",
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
      pageSize: 12,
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
      pageSize: 12,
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

  it("tells hidden colleague feedback apart from feedback nobody wrote", async () => {
    const [first, second] = detail.phases;
    const session = {
      ...first.sessions[0],
      interviewers: [
        { userId: "user-owner", name: "Anna Conti" },
        { userId: "user-other", name: "Giulia" },
      ],
      submittedBy: ["user-other"],
    };
    data.getApplicationFor.mockImplementation((_, viewer) =>
      applicationFor(
        { ...detail, phases: [{ ...first, sessions: [session] }, second] } as never,
        viewer,
      ),
    );

    const result = await execute("get_application", owner, {
      applicationId: "app-1",
      includeCv: false,
    });
    const { phases } = (
      result.data as { application: { phases: { sessions: unknown[] }[] } }
    ).application;

    expect(phases[0].sessions[0]).toMatchObject({
      feedbackSentBy: ["Giulia"],
      feedbacksHidden: true,
      feedbacks: [],
    });
    expect(phases[1].sessions[0]).toMatchObject({
      feedbackSentBy: [],
      feedbacksHidden: false,
    });
    expect(JSON.stringify(result)).not.toContain("Comunicativa");
  });

  it.each([
    [null, false, "Da avvisare"],
    [new Date("2026-12-20T10:00:00Z"), false, "Avvisato il 20 dic 2026"],
    [null, true, "Non va avvisato: non ricontattare"],
  ])("says whether the candidate knows the outcome (%s, %s)", async (notifiedAt, doNotContact, expected) => {
    data.getCandidateNotifiedAt.mockResolvedValue(notifiedAt);
    data.getApplicationFor.mockImplementation((_, viewer) =>
      applicationFor(
        {
          ...detail,
          stage: "rejected",
          candidate: { ...detail.candidate, doNotContact },
        } as never,
        viewer,
      ),
    );
    const result = await execute("get_application", owner, {
      applicationId: "app-1",
      includeCv: false,
    });
    expect(result.data).toMatchObject({
      application: { candidateNotice: expected },
    });
  });

  it("reports a new CV to the responsible, never to an interviewer", async () => {
    data.getProposedResume.mockResolvedValue({
      url: "https://r2.secret/new.pdf",
      receivedAt: new Date("2026-12-18T09:00:00Z"),
    });
    data.getApplicationFor.mockImplementation((_, viewer) =>
      applicationFor(detail as never, viewer),
    );
    const input = { applicationId: "app-1", includeCv: false };

    const asOwner = JSON.stringify(await execute("get_application", owner, input));
    expect(asOwner).toContain("Nuovo CV arrivato il 18 dic 2026");
    expect(asOwner).not.toContain("r2.secret");
    expect(asOwner).not.toContain("candidateNotice");

    data.getProposedResume.mockClear();
    const asInterviewer = await execute("get_application", interviewer, input);
    expect(JSON.stringify(asInterviewer)).not.toContain("Nuovo CV");
    expect(data.getProposedResume).not.toHaveBeenCalled();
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

  it("matches by email query without returning the email address", async () => {
    data.getCandidatePickerOptions.mockResolvedValue(candidates);
    const result = await execute("search_candidates", owner, {
      search: "mario@example.com",
    });
    const json = JSON.stringify(result);

    expect(result.data).toMatchObject({
      totalCount: 1,
      candidates: [expect.objectContaining({ candidateId: "cand-1" })],
    });
    expect(json).not.toContain("mario@example.com");
  });
});

describe("list_sessions historical statuses", () => {
  it("queries prisma for completed sessions when status is completed", async () => {
    vi.mocked(prisma.phaseSession.findMany).mockResolvedValue([
      {
        id: "sess-done",
        scheduledAt: new Date("2026-10-01T10:00:00Z"),
        durationMinutes: 45,
        status: "completed",
        meetingUrl: null,
        interviewers: [{ userId: "user-int", user: { name: "Giulia" } }],
        applicationPhase: {
          applicationId: "app-1",
          positionPhase: { name: "Tecnico" },
          application: {
            candidate: { firstName: "Ada", lastName: "Lovelace" },
            position: { title: "Backend" },
          },
        },
      },
    ] as never);

    const result = await execute("list_sessions", owner, {
      status: "completed",
      mineOnly: false,
    });

    expect(prisma.phaseSession.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: "completed" }),
      }),
    );
    expect(result.data).toEqual({
      sessions: [
        expect.objectContaining({
          sessionId: "sess-done",
          status: "completed",
          candidateName: "Ada Lovelace",
        }),
      ],
    });
  });
});

describe("new operational read tools", () => {
  it("get_phase_preparation returns checklist, questions, exercise and interviewers", async () => {
    data.getPhasePreparation.mockResolvedValue({
      positionPhaseId: "ph-1",
      positionId: "pos-1",
      positionTitle: "Backend",
      phaseName: "Tecnico",
      phaseType: "technical",
      version: 2,
      ready: true,
      interviewers: [{ userId: "u1", name: "Giulia" }],
      items: [
        { id: "i1", kind: "checklist", text: "Verifica SQL", order: 1 },
        { id: "i2", kind: "question", text: "Spiega transazioni", order: 2 },
      ],
      exercise: { id: "ex-1", title: "SQL Live", isDraft: false },
    });

    const result = await execute("get_phase_preparation", interviewer, {
      positionPhaseId: "ph-1",
    });

    expect(result.summary).toContain("Tecnico");
    expect(result.data).toMatchObject({
      positionPhaseId: "ph-1",
      checklist: ["Verifica SQL"],
      questions: ["Spiega transazioni"],
      exercise: { exerciseId: "ex-1", title: "SQL Live" },
    });
  });

  it("list_applications denies interviewers and lists filtered applications for owners", async () => {
    const denied = await execute("list_applications", interviewer, {});
    expect(denied).toEqual({ error: "Accesso non disponibile" });

    data.getFilteredApplications.mockResolvedValue({
      applications: [
        {
          id: "app-1",
          stage: "in_phases",
          candidate: { id: "c1", firstName: "Ada", lastName: "Lovelace" },
          position: { id: "p1", title: "Backend" },
          phases: [
            {
              status: "active",
              positionPhase: { name: "Tecnico" },
              sessions: [],
            },
          ],
        },
      ],
      totalCount: 1,
      currentPage: 1,
      totalPages: 1,
    });

    const result = await execute("list_applications", owner, {
      stage: "in_phases",
      page: 1,
    });

    expect(result.summary).toContain("Ada Lovelace");
    expect(result.data).toMatchObject({
      totalCount: 1,
      applications: [
        expect.objectContaining({
          applicationId: "app-1",
          candidateName: "Ada Lovelace",
          positionTitle: "Backend",
        }),
      ],
    });
  });

  it("get_session_feedback returns own feedback without scores or colleague notes", async () => {
    data.getSessionFeedbackPage.mockResolvedValue({
      id: "sess-1",
      status: "completed",
      scheduledAt: new Date("2026-10-01T10:00:00Z"),
      durationMinutes: 60,
      meetingUrl: null,
      sequence: 1,
      applicationId: "app-1",
      candidate: {
        id: "c1",
        firstName: "Ada",
        lastName: "Lovelace",
        email: "secret@example.com",
        resumeUrl: "https://r2.secret/cv.pdf",
      },
      position: { id: "p1", title: "Backend", engagementType: "internal" },
      phase: { id: "ph-1", name: "Tecnico", type: "technical" },
      interviewers: [{ userId: "user-int", name: "Giulia" }],
      checklist: [],
      questions: [],
      personalizedQuestions: [],
      exercise: null,
      isInterviewer: true,
      myFeedback: {
        id: "fb-1",
        status: "draft",
        submittedAt: null,
        notes: "Buona analisi",
        exerciseOutcome: "positive",
        practicalInfo: null,
        exerciseScores: { q1: { score: 92, note: "SECRET" } },
        exerciseScore: 92,
        items: [],
      },
      others: [
        {
          interviewerId: "other-1",
          interviewerName: "Marco",
          notes: "SECRET_COLLEAGUE",
          exerciseOutcome: "negative",
          practicalInfo: null,
          items: [],
        },
      ],
      exerciseAttempt: {
        id: "att-1",
        token: "SECRET_TOKEN",
        status: "completed",
        answers: { q1: "R1" },
        questions: [{ id: "q1", type: "open_question", question: "Q1" }],
      },
    });

    const result = await execute("get_session_feedback", interviewer, {
      sessionId: "sess-1",
    });
    const json = JSON.stringify(result);
    expect(json).not.toContain("SECRET_COLLEAGUE");
    expect(json).not.toContain("SECRET_TOKEN");
    expect(json).not.toContain("secret@example.com");
    expect(json).not.toContain("exerciseScore");
    expect(result.data).toMatchObject({
      feedback: {
        sessionId: "sess-1",
        myFeedback: { status: "Bozza" },
        exerciseAttempt: { status: "Completato", answeredCount: 1 },
      },
    });
  });

  it("get_candidate denies interviewers and omits email/CV URL for owners", async () => {
    const denied = await execute("get_candidate", interviewer, {
      candidateId: "c1",
    });
    expect(denied).toEqual({ error: "Accesso non disponibile" });

    data.getCandidateWithDetails.mockResolvedValue({
      id: "c1",
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada@secret.test",
      dateOfBirth: new Date("1990-01-01"),
      resumeUrl: "https://r2.secret/ada.pdf",
      doNotContact: false,
      doNotContactNote: null,
      applications: [],
      exerciseAttempts: [],
    });

    const result = await execute("get_candidate", owner, {
      candidateId: "c1",
      includeCv: false,
    });
    const json = JSON.stringify(result);
    expect(json).not.toContain("ada@secret.test");
    expect(json).not.toContain("r2.secret");
    expect(json).not.toContain("1990-01-01");
    expect(result.data).toMatchObject({
      candidate: { id: "c1", name: "Ada Lovelace", hasResume: true },
    });
  });

  it("list_exercises and get_exercise read the exercise catalog", async () => {
    data.getExercises.mockResolvedValue({
      exercises: [
        {
          id: "ex-1",
          title: "React Hooks",
          timeLimit: 30,
          questionCount: 1,
          positionId: "pos-1",
          positions: { title: "Frontend", experienceLevel: "Senior" },
        },
      ],
      totalCount: 1,
      currentPage: 1,
      totalPages: 1,
    });
    data.getExerciseData.mockResolvedValue({
      exercise: {
        id: "ex-1",
        title: "React Hooks",
        timeLimit: 30,
        questions: [
          {
            dbId: "q1",
            type: "open_question",
            question: "Come funziona useEffect?",
          },
        ],
      },
      position: {
        id: "pos-1",
        title: "Frontend",
        experienceLevel: "Senior",
      },
    });

    const listed = await execute("list_exercises", interviewer, { page: 1 });
    expect(listed.summary).toContain("React Hooks");

    const detail = await execute("get_exercise", interviewer, {
      exerciseId: "ex-1",
    });
    expect(detail.data).toMatchObject({
      exercise: {
        exerciseId: "ex-1",
        questions: [expect.objectContaining({ id: "q1", type: "open_question" })],
      },
    });
  });

  it("list_presets and list_reasons return presets and active reasons", async () => {
    data.getAllPresets.mockResolvedValue([
      {
        id: "pr-1",
        name: "ts-bug",
        label: "Debug TypeScript",
        questionType: "code_snippet",
        difficulty: 3,
        tags: ["TypeScript"],
      },
    ]);
    data.getActiveReasons.mockResolvedValue([
      { id: "r-1", label: "Mancanza esperienza backend", category: "triage_reject" },
    ]);

    const presets = await execute("list_presets", interviewer, {});
    expect(presets.summary).toContain("Debug TypeScript");

    const reasons = await execute("list_reasons", owner, {
      category: "triage_reject",
    });
    expect(reasons.data).toEqual({
      reasons: [
        {
          reasonId: "r-1",
          label: "Mancanza esperienza backend",
        },
      ],
    });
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
