import type { ApplicationDetail } from "@/lib/data/applications";
import {
  buildApplicationStory,
  canRecordFinalDecision,
  resolveOpenStops,
} from "@/lib/utils/application-story";

const now = new Date("2026-11-17T10:00:00.000Z");

const session = (
  id: string,
  status: "scheduled" | "in_progress" | "completed" | "cancelled",
) => ({
  id,
  status,
  scheduledAt: new Date("2026-11-18T10:00:00.000Z"),
  meetingUrl: null,
  interviewers: [],
  submittedBy: [],
  exerciseOutcomeSummary: [],
  feedbacks: [],
  exerciseAttempt: null,
});

const activePhase = {
  applicationPhaseId: "ap-1",
  positionPhaseId: "phase-1",
  name: "Conoscitivo",
  type: "screening" as const,
  order: 0,
  status: "session_planned" as const,
  outcome: null,
  reason: null,
  reasonId: null,
  note: null,
  decidedAt: null,
  decidedByName: null,
  sessions: [session("sess-1", "scheduled")],
  isPrepared: true,
};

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
  phases: [activePhase],
  futurePhases: [],
  decision: null,
};

describe("buildApplicationStory", () => {
  it("shows triage done, the current phase with its next session and the future decision", () => {
    const stops = buildApplicationStory(baseDetail, now);

    expect(stops.map((stop) => stop.key)).toEqual([
      "triage",
      "phase-ap-1",
      "decision",
    ]);
    expect(stops[0]).toMatchObject({ kind: "triage", state: "done" });
    expect(stops[1]).toMatchObject({
      kind: "phase",
      state: "current",
      title: "Conoscitivo",
      applicationPhaseId: "ap-1",
    });
    expect(stops[1].summary).toContain("Pianificata");
    expect(stops[2]).toMatchObject({ kind: "decision", state: "future" });
    expect(stops[2].unlockCondition).toBe("Si sblocca con Avanti sull'ultima fase");
  });

  it("keeps the current phase in the triage summary before the choice", () => {
    const [triage, phase, decision] = buildApplicationStory(
      { ...baseDetail, stage: "triage", phases: [], futurePhases: [
        {
          positionPhaseId: "phase-1",
          name: "Conoscitivo",
          type: "screening",
          order: 0,
          isPrepared: false,
        },
      ] },
      now,
    );

    expect(triage).toMatchObject({ state: "current", summary: "Scegli se portarla in selezione o scartarla." });
    expect(phase).toMatchObject({
      state: "future",
      summary: "Da raggiungere",
      unlockCondition: "Si sblocca con Avanti sulla fase precedente",
    });
    expect(decision.state).toBe("future");
  });

  it("describes a rejected triage with its reason", () => {
    const [triage] = buildApplicationStory(
      {
        ...baseDetail,
        stage: "rejected",
        phases: [],
        triage: { ...baseDetail.triage, reason: "Competenze tecniche" },
      },
      now,
    );
    expect(triage.summary).toBe("Non prosegue · Competenze tecniche");
  });

  it("shows an advanced phase as Avanti and the decision as current after the last phase", () => {
    const stops = buildApplicationStory(
      {
        ...baseDetail,
        phases: [{ ...activePhase, status: "advanced", outcome: "advance", decidedAt: now, sessions: [] }],
      },
      now,
    );
    expect(stops[1]).toMatchObject({ state: "done", summary: "Avanti" });
    expect(stops[2]).toMatchObject({
      state: "current",
      summary: "Tutte le fasi sono concluse: registra l'esito.",
    });
  });

  it("shows a stopped phase with its reason", () => {
    const stops = buildApplicationStory(
      {
        ...baseDetail,
        stage: "rejected",
        phases: [
          {
            ...activePhase,
            status: "stopped",
            outcome: "stop",
            reason: "Aspettative economiche",
            sessions: [],
          },
        ],
      },
      now,
    );
    expect(stops[1]).toMatchObject({ state: "done", summary: "Stop · Aspettative economiche" });
  });

  it("shows the recorded decision as done with its label", () => {
    const stops = buildApplicationStory(
      {
        ...baseDetail,
        stage: "hired",
        phases: [{ ...activePhase, status: "advanced", outcome: "advance", sessions: [] }],
        decision: {
          outcome: "hired",
          reason: null,
          note: null,
          salary: 42000,
          contractType: "Tempo indeterminato",
          dailyRate: null,
          durationMonths: null,
          decidedByName: "Anna Conti",
          decidedAt: new Date("2026-11-15T10:00:00.000Z"),
        },
      },
      now,
    );
    expect(stops[2]).toMatchObject({ state: "done" });
    expect(stops[2].summary).toBe("Assunzione · 15 nov");
  });

  it("summarises the awaiting decision state", () => {
    const stops = buildApplicationStory(
      {
        ...baseDetail,
        phases: [
          { ...activePhase, status: "awaiting_decision", sessions: [session("sess-1", "completed")] },
        ],
      },
      now,
    );
    expect(stops[1].summary).toBe("In attesa · tutti i riscontri inviati");
  });

  it("summarises a completed session still waiting for feedback", () => {
    const stops = buildApplicationStory(
      {
        ...baseDetail,
        phases: [
          {
            ...activePhase,
            status: "session_planned",
            sessions: [session("sess-1", "completed")],
          },
        ],
      },
      now,
    );
    expect(stops[1].summary).toBe("In attesa dei riscontri");
  });
});

describe("canRecordFinalDecision", () => {
  it("is true only when in_phases, no decision, no future phases and last phase advanced", () => {
    const ready = {
      ...baseDetail,
      stage: "in_phases" as const,
      decision: null,
      futurePhases: [],
      phases: [{ ...activePhase, status: "advanced" as const }],
    };

    expect(canRecordFinalDecision(ready)).toBe(true);
    expect(canRecordFinalDecision({ ...ready, stage: "rejected" })).toBe(false);
    expect(
      canRecordFinalDecision({
        ...ready,
        futurePhases: [
          {
            positionPhaseId: "p-2",
            name: "Finale",
            type: "final",
            order: 2,
            isPrepared: true,
          },
        ],
      }),
    ).toBe(false);
    expect(
      canRecordFinalDecision({
        ...ready,
        phases: [{ ...activePhase, status: "awaiting_decision" }],
      }),
    ).toBe(false);
  });
});

describe("resolveOpenStops", () => {
  const stops = buildApplicationStory(baseDetail, now);

  it("opens no stop without a tab", () => {
    expect(resolveOpenStops(undefined, stops)).toEqual([]);
  });

  it("opens an exact stop key", () => {
    expect(resolveOpenStops("phase-ap-1", stops)).toEqual(["phase-ap-1"]);
  });

  it("maps the legacy decisione name to the decision stop", () => {
    expect(resolveOpenStops("decisione", stops)).toEqual(["decision"]);
  });

  it("ignores an unknown tab", () => {
    expect(resolveOpenStops("sconosciuto", stops)).toEqual([]);
  });
});
