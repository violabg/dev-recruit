import type { ApplicationDetail, StoryPhase } from "@/lib/data/applications";
import { getNextAction } from "@/lib/utils/next-action";

const phase = (overrides: Partial<StoryPhase> = {}): StoryPhase => ({
  applicationPhaseId: "ap-1",
  positionPhaseId: "phase-1",
  name: "Conoscitivo",
  type: "screening",
  order: 0,
  status: "pending",
  outcome: null,
  reason: null,
  reasonId: null,
  note: null,
  decidedAt: null,
  sessions: [],
  isPrepared: true,
  ...overrides,
});

const baseDetail: ApplicationDetail = {
  id: "app-1",
  stage: "in_phases",
  stageChangedAt: new Date("2026-11-10T10:00:00.000Z"),
  createdAt: new Date("2026-11-01T10:00:00.000Z"),
  candidate: {
    id: "cand-1",
    firstName: "Elena",
    lastName: "Ricci",
    email: "elena@example.com",
    resumeUrl: null,
    doNotContact: false,
    doNotContactNote: null,
  },
  position: {
    id: "pos-1",
    title: "Sviluppatore backend",
    engagementType: "internal",
    ownerId: "user-owner",
    ownerName: "Anna Conti",
    status: "open",
  },
  triage: {
    reasonId: null,
    reason: null,
    note: null,
    triagedAt: null,
    triagedByName: null,
  },
  resumeEvaluation: null,
  practicalInfo: null,
  phases: [phase()],
  futurePhases: [],
  decision: null,
};

describe("getNextAction", () => {
  it("is closed when the application has a decision", () => {
    expect(
      getNextAction({
        ...baseDetail,
        stage: "hired",
        decision: {
          outcome: "hired",
          reason: null,
          note: null,
          salary: null,
          contractType: null,
          dailyRate: null,
          durationMonths: null,
          decidedByName: null,
          decidedAt: null,
        },
      }),
    ).toEqual({ kind: "closed", label: "Candidatura chiusa" });
  });

  it("is closed when the application is rejected", () => {
    expect(getNextAction({ ...baseDetail, stage: "rejected" })).toMatchObject({
      kind: "closed",
    });
  });

  it("is triage at the triage stage", () => {
    expect(
      getNextAction({ ...baseDetail, stage: "triage", phases: [] }),
    ).toEqual({
      kind: "triage",
      label: "Fai il triage",
      href: "/dashboard/applications/app-1",
    });
  });

  it("asks for the final decision when every reached phase is advanced", () => {
    expect(
      getNextAction({
        ...baseDetail,
        phases: [phase({ status: "advanced", outcome: "advance" })],
      }),
    ).toEqual({
      kind: "final_decision",
      label: "Registra la decisione finale",
      href: "/dashboard/applications/app-1/decision",
    });
  });

  it("asks to prepare the current phase when it has no preparation", () => {
    expect(
      getNextAction({
        ...baseDetail,
        phases: [phase({ isPrepared: false })],
      }),
    ).toEqual({
      kind: "prepare_phase",
      label: "Prepara la fase",
      href: "/dashboard/positions/pos-1/phases/phase-1",
      applicationPhaseId: "ap-1",
    });
  });

  it("asks for avanti o stop when the phase awaits the decision", () => {
    expect(
      getNextAction({
        ...baseDetail,
        phases: [phase({ status: "awaiting_decision" })],
      }),
    ).toEqual({
      kind: "advance_or_stop",
      label: "Avanti o stop",
      applicationPhaseId: "ap-1",
    });
  });

  it("points to the session when one is scheduled or in progress", () => {
    const scheduled = getNextAction({
      ...baseDetail,
      phases: [
        phase({
          status: "session_planned",
          sessions: [
            {
              id: "sess-1",
              status: "scheduled",
              scheduledAt: new Date(),
              meetingUrl: null,
              interviewers: [],
              testOutcomeSummary: [],
              feedbacks: [],
              assessment: null,
            },
          ],
        }),
      ],
    });
    expect(scheduled).toMatchObject({
      kind: "wait_session",
      label: "Sessione pianificata",
      href: "/dashboard/sessions/sess-1",
    });

    const inProgress = getNextAction({
      ...baseDetail,
      phases: [
        phase({
          status: "session_planned",
          sessions: [
            {
              id: "sess-2",
              status: "in_progress",
              scheduledAt: new Date(),
              meetingUrl: null,
              interviewers: [],
              testOutcomeSummary: [],
              feedbacks: [],
              assessment: null,
            },
          ],
        }),
      ],
    });
    expect(inProgress).toMatchObject({
      kind: "wait_session",
      label: "Sessione in corso",
    });
  });

  it("waits for the feedbacks when the phase is planned without an active session", () => {
    expect(
      getNextAction({
        ...baseDetail,
        phases: [phase({ status: "session_planned" })],
      }),
    ).toEqual({
      kind: "wait_feedback",
      label: "Attendi i riscontri",
      applicationPhaseId: "ap-1",
    });
  });

  it("asks to schedule the session for a pending phase", () => {
    expect(getNextAction(baseDetail)).toEqual({
      kind: "schedule_session",
      label: "Pianifica la sessione",
      href: "/dashboard/applications/app-1/sessions/new?phase=ap-1",
      applicationPhaseId: "ap-1",
    });
  });
});
