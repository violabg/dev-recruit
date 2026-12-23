/**
 * This oracle owns whose turn it is on an application: the phase status the
 * services store (`refreshPhaseStatus`, through scheduling, starting,
 * completing, cancelling and no-showing a session and submitting feedback),
 * the next turn the board shows (`getApplicationsByPosition` → `nextTurn`),
 * the queues of "Le mie azioni" (`getActionCenterData`), and the commands
 * that move an application on: triage (`triageApplication`), avanti
 * (`advanceApplicationPhase`), stop (`stopApplication`), the final decision
 * (`recordFinalDecision`) and a phase added to the path (`addPositionPhase`),
 * and the admin's corrections of a session, a feedback or the application's
 * stage (`adminUpdateSession`, `adminDeleteSession`, `adminUpdateFeedback`,
 * `adminDeleteFeedback`, `adminUpdateApplication`).
 *
 * ```ts
 * // one phase; session S1 (Marco) completed without Marco's feedback;
 * // session S2 (Giulia) completed with Giulia's feedback
 * board turn        // → Marco, "riscontro"; the phase stays session_planned
 * Le mie azioni     // → feedbackToWrite: Marco @ S1; nothing ready for decision
 * // every phase advanced, waiting for the final decision
 * addPositionPhase(actor, positionId, { name: "Extra", type: "technical" })
 * // → refused: "Una candidatura aspetta la decisione finale: …"
 * adminDeleteSession(prisma, onlySessionId)
 * // → the phase is pending again and sits in withoutSession
 * ```
 *
 * Why can an older session matter? A phase can hold several sessions: one is
 * re-run (no-show, a technical problem, a second round) while an interviewer
 * of the first still owes feedback. Every place that names the turn has to
 * read the same sessions, or the owner is offered avanti while "Le mie
 * azioni" still asks for feedback that nobody will ever need again.
 *
 * The laws. Turn agreement: after every step of a history, for each
 * application, the stage, the phase status, the statuses of its sessions
 * (stop cancels the open one), the board's next turn and the queues of "Le
 * mie azioni" are the ones the rules give (the comment of
 * lib/utils/next-turn.ts, which says the three follow the same rules): the
 * owner triages (or adds the phases when the path is empty), plans a phase
 * without a session, gives avanti or stop once every completed session of
 * the phase has all its feedback, and records the final decision after the
 * last phase; the panel holds the active session; an interviewer who owes
 * feedback on any completed session of the phase writes it. "Triage" is the
 * triage queue, "avanti o stop" is readyForDecision, "pianificare la
 * sessione" is withoutSession, "decisione finale" is finalDecisions,
 * "sessione" is upcomingSessions with the same panel; feedbackToWrite holds
 * whoever owes feedback on a completed session of the undecided current
 * phase, and the panel of a session in progress. Never stuck: while an
 * application is open its next turn names someone, and the service accepts
 * the action the turn names. Feedback settles: a feedbackToWrite row of an
 * open application is always for a session of its current phase, before
 * that phase is decided. Decisions by Paolo Bernardini (GitHub violabg),
 * 2026-12-09: feedback missing on any completed session of the phase blocks
 * the decision; a phase cannot be added while an application of the
 * position waits for its final decision; after an admin correction of a
 * session or a feedback the phase status is the one the flow gives for the
 * sessions and feedback that remain. Deleting the only session must not
 * leave "session_planned" with nothing planned, nor "awaiting_decision"
 * with no interview behind it. Decision by Paolo Bernardini (GitHub violabg),
 * 2026-12-13: an application an admin closes by its stage alone takes no
 * new session and no final decision, though its phase still says otherwise
 * ("A closed application never changes automatically and never reopens from
 * the working area", knowledge/domain_model.md); every phase holds only the
 * sessions its own commands scheduled; every stage change stamps its time.
 * Decisions by Paolo Bernardini (GitHub violabg), 2026-12-13 (later): an
 * admin correction of a session or a feedback of a phase already advanced or
 * stopped never changes its status. Decision by Paolo Bernardini (GitHub
 * violabg), 2026-12-23: a phase has one active session at most, so an admin
 * correction that would put a session back to scheduled or in progress while
 * another of its phase is active is refused. Feedback result: an accepted feedback
 * returns the phase's status after it.
 *
 * How the oracle knows. The model is a small state machine of the rules
 * written from the comments above and the decisions, not from the services:
 * it replays the history's commands on two applications of one position,
 * decides which ones are accepted, and gives the expected stage, status,
 * turn and queues of each application after each step. The driver runs the
 * real services against an in-memory database (tests/mocks/memory-prisma.ts)
 * and reads the board and "Le mie azioni" through the real data functions,
 * then tries the action the board names on a copy of the database. Two
 * applications make a query that mixes them up visible.
 *
 * Limits: one position, two applications, three interviewers; no
 * reschedule and no exercise; the admin corrections cover sessions and
 * feedback of the current phase and closing the application's stage, not
 * reopening it nor the direct edit of a phase's status
 * (`adminUpdateApplicationPhase`), which is an override by design. The cache
 * of the data functions is not exercised (the tests run them directly), and
 * the in-memory database answers only the query shapes these services use.
 */
import { oracleProperty, differs, pass, violation } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import fc from "fast-check";
import { describe, vi } from "vitest";
import { memoryPrisma } from "../../mocks/memory-prisma";
import { checkProjectedReads, projectedReads } from "../../mocks/projected-reads";

vi.mock("@/lib/prisma", async () => ({
  default: (await import("../../mocks/memory-prisma")).memoryPrisma.client,
}));

import { getActionCenterData, getApplicationsByPosition } from "@/lib/data/applications";
import { advanceApplicationPhase, stopApplication } from "@/lib/services/application-phases";
import { recordFinalDecision } from "@/lib/services/application-decisions";
import { triageApplication } from "@/lib/services/applications";
import { addPositionPhase } from "@/lib/services/position-phases";
import {
  cancelSession,
  completeSession,
  markSessionNoShow,
  scheduleSession,
  startSession,
} from "@/lib/services/sessions";
import { submitFeedback } from "@/lib/services/session-feedback";
import { UserError } from "@/lib/services/user-error";
import {
  adminDeleteFeedback,
  adminDeleteSession,
  adminUpdateApplication,
  adminUpdateFeedback,
  adminUpdateSession,
} from "@/lib/services/admin-corrections";

const AUTHORITY =
  "The comment of nextTurn (lib/utils/next-turn.ts): the turn follows the same rules as 'Le mie azioni' and the phase status (refreshPhaseStatus). Decisions by Paolo Bernardini (GitHub violabg), 2026-12-09: feedback missing on any completed session of the phase blocks avanti/stop; a phase cannot be added while an application of the position waits for its final decision; after an admin correction of a session or a feedback (update or delete) the phase status is the one the flow gives for what remains. Decisions by Paolo Bernardini (GitHub violabg), 2026-12-13: an application an admin closes by its stage takes no new session nor final decision (knowledge/domain_model.md: a closed application never reopens from the working area); every stage change stamps its time. Decisions by Paolo Bernardini (GitHub violabg), 2026-12-13 (later): an admin correction of a session or a feedback of a phase already advanced or stopped never changes the phase's status; submitting a feedback returns the phase's status after it";

// ---------------------------------------------------------------- histories

const OPS = [
  "schedule",
  "start",
  "complete",
  "submit",
  "submit",
  "advance",
  "cancel",
  "noShow",
  "stop",
  "final",
  "addPhase",
  "triage",
  "discard",
  "adminDelete",
  "adminStatus",
  "adminReopen",
  "adminDropFeedback",
  "adminClose",
] as const;
type Op = (typeof OPS)[number];

const USERS = ["u1", "u2", "u3"] as const;
const OWNER = "owner";
const APPS = ["app1", "app2"] as const;

/**
 * `pick` chooses a session of the current phase, 0 being the most recent: a
 * completed one for feedback, any one for the admin's session corrections.
 * `panel` also gives the status the admin sets (ADMIN_STATUSES).
 */
type Step = { app: number; op: number; who: number; panel: number; pick: number };
type History = { phases: number; triage: boolean[]; steps: Step[] };

const stepArbitrary = fc.record({
  app: fc.integer({ min: 0, max: 1 }),
  op: fc.integer({ min: 0, max: OPS.length - 1 }),
  who: fc.integer({ min: 0, max: 2 }),
  panel: fc.integer({ min: 1, max: 7 }),
  pick: fc.integer({ min: 0, max: 3 }),
});

const historyArbitrary = fc.record({
  phases: fc.integer({ min: 0, max: 3 }),
  triage: fc.array(fc.boolean(), { minLength: 2, maxLength: 2 }),
  steps: fc.array(stepArbitrary, { minLength: 1, maxLength: 28 }),
});

type Command = { app: number; op: Op; who: string; panel: string[]; pick: number; status: (typeof ADMIN_STATUSES)[number] };
type Plan = { history: History; commands: Command[] };

const ADMIN_STATUSES = ["scheduled", "in_progress", "completed", "cancelled", "no_show"] as const;

const panelOf = (mask: number) => USERS.filter((_, i) => mask & (1 << i));

function resolve(history: History): Plan {
  return {
    history,
    commands: history.steps.map((step) => ({
      app: step.app,
      op: OPS[step.op]!,
      who: USERS[step.who]!,
      panel: panelOf(step.panel),
      pick: step.pick,
      status: ADMIN_STATUSES[step.panel % ADMIN_STATUSES.length]!,
    })),
  };
}

/** A step by name, for the constructed histories */
const s = (op: Op, options: { app?: number; who?: number; panel?: number; pick?: number } = {}): Step => ({
  app: options.app ?? 0,
  op: OPS.indexOf(op),
  who: options.who ?? 0,
  panel: options.panel ?? 1,
  pick: options.pick ?? 0,
});
const U1 = 1;
const U2 = 2;
const U12 = 3;

/** One interview of an application's current phase with every feedback in */
const interview = (panel = U1, app = 0): Step[] => [
  s("schedule", { app, panel }),
  s("start", { app }),
  s("complete", { app }),
  ...panelOf(panel).map((user) => s("submit", { app, who: USERS.indexOf(user as (typeof USERS)[number]) })),
];

const IN_PHASES = [false, false];

const constructed = [
  {
    name: "older interview with feedback missing",
    enters: ["interview re-run while feedback is missing", "two completed interviews in one phase"],
    build: (): History => ({
      phases: 1,
      triage: IN_PHASES,
      steps: [s("schedule", { panel: U1 }), s("start"), s("complete"), ...interview(U2), s("advance"), s("submit", { who: 0, pick: 1 }), s("advance")],
    }),
  },
  {
    name: "phase added after the last one",
    enters: ["phase added while waiting for the final decision"],
    build: (): History => ({ phases: 1, triage: IN_PHASES, steps: [...interview(), s("advance"), s("addPhase"), s("final")] }),
  },
  {
    name: "phase added before the last decision",
    enters: ["phase added mid-path", "advanced into an added phase"],
    build: (): History => ({ phases: 1, triage: IN_PHASES, steps: [...interview(), s("addPhase"), s("advance"), ...interview(U2), s("advance"), s("final")] }),
  },
  {
    name: "phase added while another application is past an advanced phase",
    enters: ["phase added mid-path", "second phase reached"],
    build: (): History => ({ phases: 2, triage: IN_PHASES, steps: [...interview(), s("advance"), s("addPhase", { app: 1 }), ...interview(U2), s("advance"), s("advance", { app: 1 })] }),
  },
  {
    name: "two phases to the final decision",
    enters: ["second phase reached", "final decision recorded"],
    build: (): History => ({ phases: 2, triage: IN_PHASES, steps: [...interview(), s("advance"), ...interview(U12), s("advance"), s("final")] }),
  },
  {
    name: "session commands out of order",
    enters: ["session command refused in its state", "cancelled interview", "no-show"],
    build: (): History => ({
      phases: 1,
      triage: IN_PHASES,
      steps: [
        s("schedule"), s("complete"), s("start"), s("start"), s("cancel"), s("noShow"), s("complete"), s("complete"), s("start"), s("cancel"), s("noShow"),
        s("schedule", { panel: U2 }), s("cancel"), s("start"), s("complete"), s("noShow"),
        s("schedule", { panel: U2 }), s("noShow"), s("start"), s("complete"), s("cancel"),
      ],
    }),
  },
  {
    name: "an advanced phase scheduled from a stale page",
    enters: ["advanced phase refused", "second phase reached"],
    build: (): History => ({ phases: 2, triage: IN_PHASES, steps: [...interview(), s("advance"), s("schedule", { pick: 1 }), s("schedule", { panel: U2 })] }),
  },
  {
    name: "panel of two, one feedback in",
    enters: ["panel partly submitted"],
    build: (): History => ({ phases: 1, triage: IN_PHASES, steps: [s("schedule", { panel: U12 }), s("start"), s("complete"), s("submit", { who: 1 }), s("advance"), s("submit", { who: 0 })] }),
  },
  {
    name: "stopped with an interview open",
    enters: ["stopped with an interview open", "stopped"],
    build: (): History => ({ phases: 2, triage: IN_PHASES, steps: [s("schedule"), s("stop"), s("schedule"), s("submit")] }),
  },
  {
    name: "cancelled then no-show then held",
    enters: ["cancelled interview", "no-show"],
    build: (): History => ({ phases: 1, triage: IN_PHASES, steps: [s("schedule"), s("cancel"), s("schedule"), s("noShow"), ...interview(), s("advance")] }),
  },
  {
    name: "feedback before the end of the interview",
    enters: ["feedback refused"],
    build: (): History => ({ phases: 1, triage: IN_PHASES, steps: [s("schedule"), s("start"), s("submit"), s("complete"), s("submit"), s("submit")] }),
  },
  {
    name: "triage on an empty path",
    enters: ["triage without phases", "triaged into selection", "discarded in triage"],
    build: (): History => ({ phases: 0, triage: [true, true], steps: [s("triage"), s("addPhase", { app: 1 }), s("triage"), s("discard", { app: 1 }), ...interview(), s("advance")] }),
  },
  {
    // The panel's feedback is all in: completing again must make the phase wait for the decision
    name: "a finished interview put back in progress by admin, then completed",
    enters: ["session status set by admin"],
    build: (): History => ({ phases: 1, triage: IN_PHASES, steps: [...interview(), s("adminStatus", { panel: 1 }), s("complete"), s("advance")] }),
  },
  {
    // The decision is due, but an admin has closed the application by its stage alone
    name: "an application closed by admin, then scheduled",
    enters: ["application closed by admin", "schedule refused on a closed application"],
    build: (): History => ({ phases: 1, triage: IN_PHASES, steps: [...interview(), s("adminClose"), s("schedule"), s("advance"), s("final")] }),
  },
  {
    name: "a final decision on an application the admin closed",
    enters: ["application closed by admin", "final decision refused on a closed application"],
    build: (): History => ({ phases: 1, triage: IN_PHASES, steps: [...interview(), s("advance"), s("adminClose"), s("final"), s("adminClose")] }),
  },
  {
    name: "closed by admin with an interview scheduled",
    enters: ["application closed by admin", "schedule refused on a closed application"],
    build: (): History => ({ phases: 1, triage: IN_PHASES, steps: [s("schedule"), s("adminClose"), s("start"), s("complete"), s("submit"), s("schedule", { panel: U2 }), s("triage", { app: 1 })] }),
  },
  {
    name: "admin deletes the only scheduled session",
    enters: ["session deleted by admin", "phase emptied by admin"],
    build: (): History => ({ phases: 1, triage: IN_PHASES, steps: [s("schedule"), s("adminDelete")] }),
  },
  {
    name: "admin deletes the only completed interview",
    enters: ["session deleted by admin", "phase emptied by admin"],
    build: (): History => ({ phases: 1, triage: IN_PHASES, steps: [...interview(), s("adminDelete"), s("advance"), ...interview(U2), s("advance")] }),
  },
  {
    name: "admin deletes the re-run, the older interview owes feedback",
    enters: ["session deleted by admin", "interview re-run while feedback is missing"],
    build: (): History => ({ phases: 1, triage: IN_PHASES, steps: [s("schedule", { panel: U1 }), s("start"), s("complete"), s("schedule", { panel: U2 }), s("adminDelete"), s("submit"), s("advance")] }),
  },
  {
    name: "admin reopens and deletes feedback",
    enters: ["feedback reopened by admin", "feedback deleted by admin"],
    build: (): History => ({ phases: 1, triage: IN_PHASES, steps: [...interview(U12), s("adminReopen"), s("advance"), s("submit"), s("adminDropFeedback", { who: 1 }), s("advance"), s("submit", { who: 1 }), s("advance")] }),
  },
  {
    name: "admin sets a session's status",
    enters: ["session status set by admin"],
    // panel 3 → cancelled, panel 2 → completed
    build: (): History => ({ phases: 1, triage: IN_PHASES, steps: [s("schedule"), s("adminStatus", { panel: 3 }), s("schedule"), s("adminStatus", { panel: 2 }), s("submit"), s("advance")] }),
  },
  {
    // panel 1 → in_progress, panel 5 → scheduled: the held interview stays held, the new one keeps the turn
    name: "admin puts an old interview back while another is planned",
    enters: ["reactivation refused while another session is active"],
    build: (): History => ({ phases: 1, triage: IN_PHASES, steps: [...interview(U1), s("schedule", { panel: U2 }), s("adminStatus", { panel: 1, pick: 1 }), s("adminStatus", { panel: 5, pick: 1 }), s("start"), s("complete"), s("submit", { who: 1 }), s("advance")] }),
  },
  {
    name: "both applications in the same phase",
    enters: ["two applications in phases"],
    build: (): History => ({ phases: 2, triage: IN_PHASES, steps: [s("schedule", { panel: U1 }), s("schedule", { app: 1, panel: U2 }), s("start", { app: 1 }), s("complete", { app: 1 }), s("start"), s("stop", { app: 1 }), s("complete"), s("submit")] }),
  },
];

const DECIDED_CORRECTIONS = [
  {
    // Marco sends his feedback after the stop; the admin then corrects the stopped phase
    name: "admin corrects a stopped phase",
    enters: ["feedback sent on a stopped phase", "decided phase corrected by admin"],
    build: (): History => ({
      phases: 1,
      triage: IN_PHASES,
      steps: [s("schedule", { panel: U12 }), s("start"), s("complete"), s("submit"), s("stop"), s("submit", { who: 1 }), s("adminReopen", { who: 1 }), s("adminStatus", { panel: 1 }), s("adminDropFeedback"), s("adminDelete")],
    }),
  },
  {
    name: "admin corrects the last phase after avanti",
    enters: ["decided phase corrected by admin"],
    build: (): History => ({
      phases: 1,
      triage: IN_PHASES,
      steps: [...interview(U12), s("advance"), s("adminReopen"), s("adminStatus", { panel: 1 }), s("adminDropFeedback", { who: 1 }), s("adminDelete"), s("final")],
    }),
  },
];
constructed.push(...DECIDED_CORRECTIONS);

const STATES = [
  "interview re-run while feedback is missing",
  "two completed interviews in one phase",
  "phase added while waiting for the final decision",
  "phase added mid-path",
  "advanced into an added phase",
  "second phase reached",
  "final decision recorded",
  "panel partly submitted",
  "stopped",
  "stopped with an interview open",
  "cancelled interview",
  "no-show",
  "feedback refused",
  "triage without phases",
  "triaged into selection",
  "discarded in triage",
  "two applications in phases",
  "session deleted by admin",
  "phase emptied by admin",
  "feedback reopened by admin",
  "feedback deleted by admin",
  "session status set by admin",
  "reactivation refused while another session is active",
  "advanced phase refused",
  "session command refused in its state",
  "application closed by admin",
  "schedule refused on a closed application",
  "final decision refused on a closed application",
  "feedback sent on a stopped phase",
  "decided phase corrected by admin",
];

const histories = {
  arbitrary: historyArbitrary,
  states: STATES,
  runs: 60,
  fixedSeeds: [20261209],
  constructed,
};

// ---------------------------------------------------------------- model

type MSession = { status: string; panel: string[]; submitted: string[] };
type MPhase = { pos: number; status: string; sessions: MSession[] };
/** `stageChangedAt`: the step that last changed the stage, null while it is the seeded one */
type MApp = { phases: MPhase[]; stage: string; decided: boolean; stageChangedAt: number | null };
type MState = { phaseCount: number; apps: MApp[] };

type Turn = { action: string; people: string[] } | null;
type Queues = {
  triage: boolean;
  ready: boolean;
  final: boolean;
  without: boolean;
  /** Interviewers of the application's upcoming sessions */
  upcoming: string[];
  /** Interviewers owing feedback on a completed session */
  feedback: string[];
  /** Interviewers of a session in progress (feedback written live) */
  feedbackLive: string[];
};
/** `phaseSessions`: how many sessions each phase entered holds, in path order */
type View = { stage: string; stageChangedAt: number | null; status: string | null; sessions: string[]; phaseSessions: number[]; turn: Turn; queues: Queues };
/** `results`: the phase status an accepted feedback returns, per step; null for every other step */
type Expected = { views: View[][]; states: string[]; results: (string | null)[] };

const ACTIVE = ["scheduled", "in_progress"];
const OPEN_STAGES = ["triage", "in_phases"];
const sorted = (ids: Iterable<string>) => [...new Set(ids)].sort();

const currentOf = (app: MApp) =>
  app.phases.find((phase) => phase.status !== "advanced") ?? app.phases.at(-1) ?? null;

const missingOf = (session: MSession) => session.panel.filter((id) => !session.submitted.includes(id));

/** The status rule: the active session, else every completed session's feedback */
function derive(phase: MPhase) {
  if (phase.status === "advanced" || phase.status === "stopped") return;
  const completed = phase.sessions.filter((x) => x.status === "completed");
  if (phase.sessions.some((x) => ACTIVE.includes(x.status))) phase.status = "session_planned";
  else if (completed.length === 0) phase.status = "pending";
  else phase.status = completed.every((x) => missingOf(x).length === 0) ? "awaiting_decision" : "session_planned";
}

function turnOf(state: MState, app: MApp): Turn {
  if (app.stage === "triage") return { action: state.phaseCount > 0 ? "triage" : "aggiungere le fasi", people: [OWNER] };
  if (app.stage !== "in_phases") return null;
  const phase = currentOf(app);
  if (!phase || phase.status === "stopped") return null;
  if (phase.status === "advanced") return { action: "decisione finale", people: [OWNER] };
  if (phase.status === "awaiting_decision") return { action: "avanti o stop", people: [OWNER] };
  const active = phase.sessions.find((x) => ACTIVE.includes(x.status));
  if (active) return { action: "sessione", people: sorted(active.panel) };
  const missing = phase.sessions.filter((x) => x.status === "completed").flatMap(missingOf);
  if (missing.length > 0) return { action: "riscontro", people: sorted(missing) };
  return { action: "pianificare la sessione", people: [OWNER] };
}

/** Feedback owed on the completed sessions of the current phase, while that phase is undecided */
function owedFeedback(app: MApp): string[] {
  const phase = currentOf(app);
  if (app.stage !== "in_phases" || !phase || phase.status === "advanced" || phase.status === "stopped") return [];
  return sorted(phase.sessions.filter((x) => x.status === "completed").flatMap(missingOf));
}

function viewOf(state: MState, app: MApp): View {
  const turn = turnOf(state, app);
  const phase = currentOf(app);
  // A decided phase asks nobody for feedback (feedback settles), even for a session an admin set back in progress
  const live = app.stage === "in_phases" && phase?.status !== "advanced" && phase?.status !== "stopped" ? phase?.sessions.find((x) => x.status === "in_progress") : undefined;
  const action = turn?.action;
  return {
    stage: app.stage,
    stageChangedAt: app.stageChangedAt,
    status: phase?.status ?? null,
    sessions: phase?.sessions.map((x) => x.status) ?? [],
    phaseSessions: app.phases.map((p) => p.sessions.length),
    turn,
    queues: {
      triage: app.stage === "triage",
      ready: action === "avanti o stop",
      final: action === "decisione finale",
      without: action === "pianificare la sessione",
      upcoming: action === "sessione" ? turn!.people : [],
      feedback: owedFeedback(app),
      feedbackLive: live ? sorted(missingOf(live)) : [],
    },
  };
}

function model(plan: Plan): Expected {
  const state: MState = {
    phaseCount: plan.history.phases,
    apps: plan.history.triage.map((inTriage) => ({
      phases: inTriage || plan.history.phases === 0 ? [] : [{ pos: 0, status: "pending", sessions: [] }],
      stage: inTriage || plan.history.phases === 0 ? "triage" : "in_phases",
      decided: false,
      stageChangedAt: null,
    })),
  };
  const states = new Set<string>();
  const views: View[][] = [];
  const results: (string | null)[] = [];
  const waitingForFinal = (app: MApp) => app.stage === "in_phases" && !app.decided && app.phases.length > 0 && app.phases.every((p) => p.status === "advanced");

  for (const [i, command] of plan.commands.entries()) {
    const app = state.apps[command.app]!;
    // Every stage change stamps its time; writing the same stage is no change
    const moveTo = (stage: string) => {
      if (app.stage !== stage) [app.stage, app.stageChangedAt] = [stage, i];
    };
    const phase = currentOf(app);
    const latest = phase?.sessions.at(-1);
    const open = app.stage === "in_phases";
    const decided = phase?.status === "advanced" || phase?.status === "stopped";
    let result: string | null = null;
    switch (command.op) {
      case "schedule":
        // A closed application takes no session, whatever its phase says
        if (!open && phase && phase.status !== "advanced" && phase.status !== "stopped") states.add("schedule refused on a closed application");
        // An odd pick schedules from a stale page: an earlier phase already advanced, which is refused
        if (command.pick % 2 === 1 && app.phases.some((p) => p !== phase && p.status === "advanced")) {
          states.add("advanced phase refused");
          break;
        }
        if (phase && open && phase.status !== "advanced" && phase.status !== "stopped" && !phase.sessions.some((x) => ACTIVE.includes(x.status))) {
          if (phase.sessions.some((x) => x.status === "completed" && missingOf(x).length > 0)) states.add("interview re-run while feedback is missing");
          phase.sessions.push({ status: "scheduled", panel: command.panel, submitted: [] });
          derive(phase);
        }
        break;
      case "start":
        if (latest?.status === "scheduled") latest.status = "in_progress";
        else if (latest) states.add("session command refused in its state");
        break;
      case "complete":
        if (latest && latest.status !== "in_progress") states.add("session command refused in its state");
        if (phase && latest?.status === "in_progress") {
          latest.status = "completed";
          derive(phase);
          if (phase.sessions.filter((x) => x.status === "completed").length > 1) states.add("two completed interviews in one phase");
        }
        break;
      case "cancel":
      case "noShow":
        if (latest && latest.status !== "scheduled") states.add("session command refused in its state");
        if (phase && latest?.status === "scheduled") {
          latest.status = command.op === "cancel" ? "cancelled" : "no_show";
          states.add(command.op === "cancel" ? "cancelled interview" : "no-show");
          derive(phase);
        }
        break;
      case "submit": {
        if (!phase) break;
        const completed = phase.sessions.filter((x) => x.status === "completed");
        const target = completed.length > 0 ? completed[completed.length - 1 - (command.pick % completed.length)]! : latest;
        if (!target) break;
        if (target.status === "completed" && target.panel.includes(command.who) && !target.submitted.includes(command.who)) {
          target.submitted.push(command.who);
          if (target.panel.length > 1 && missingOf(target).length > 0) states.add("panel partly submitted");
          if (phase.status === "stopped") states.add("feedback sent on a stopped phase");
          derive(phase);
          result = phase.status;
        } else if (target.status !== "completed") {
          states.add("feedback refused");
        }
        break;
      }
      case "advance":
        if (phase && open && phase.status === "awaiting_decision") {
          phase.status = "advanced";
          if (phase.pos + 1 < state.phaseCount) {
            app.phases.push({ pos: phase.pos + 1, status: "pending", sessions: [] });
            states.add("second phase reached");
            if (phase.pos + 1 >= plan.history.phases) states.add("advanced into an added phase");
          }
        }
        break;
      case "stop":
        if (phase && open && phase.status !== "advanced") {
          if (phase.sessions.some((x) => ACTIVE.includes(x.status))) states.add("stopped with an interview open");
          phase.status = "stopped";
          for (const x of phase.sessions) if (ACTIVE.includes(x.status)) x.status = "cancelled";
          moveTo("rejected");
          states.add("stopped");
        }
        break;
      case "final":
        // A closed application never reopens from the working area (knowledge/domain_model.md)
        if (!open && !app.decided && app.phases.some((p) => p.status === "advanced")) states.add("final decision refused on a closed application");
        if (open && !app.decided && app.phases.some((p) => p.pos === state.phaseCount - 1 && p.status === "advanced")) {
          app.decided = true;
          moveTo("hired");
          states.add("final decision recorded");
        }
        break;
      case "addPhase":
        if (state.apps.some(waitingForFinal)) {
          states.add("phase added while waiting for the final decision");
        } else {
          state.phaseCount += 1;
          if (state.apps.some((a) => a.stage === "in_phases")) states.add("phase added mid-path");
        }
        break;
      case "triage":
        if (app.stage === "triage") {
          if (state.phaseCount === 0) {
            states.add("triage without phases");
          } else {
            moveTo("in_phases");
            app.phases.push({ pos: 0, status: "pending", sessions: [] });
            states.add("triaged into selection");
          }
        }
        break;
      case "discard":
        if (app.stage === "triage") {
          moveTo("rejected");
          states.add("discarded in triage");
        }
        break;
      // Admin corrections: the phase status follows the sessions that remain, as the flow's own rule gives it
      case "adminDelete":
      case "adminStatus": {
        if (!phase || phase.sessions.length === 0) break;
        const index = phase.sessions.length - 1 - (command.pick % phase.sessions.length);
        if (command.op === "adminDelete") {
          phase.sessions.splice(index, 1);
          states.add("session deleted by admin");
          if (phase.sessions.length === 0) states.add("phase emptied by admin");
        } else {
          // One active session per phase: the correction is refused, nothing changes
          if (ACTIVE.includes(command.status) && phase.sessions.some((x, i) => i !== index && ACTIVE.includes(x.status))) {
            states.add("reactivation refused while another session is active");
            break;
          }
          phase.sessions[index]!.status = command.status;
          states.add("session status set by admin");
        }
        if (decided) states.add("decided phase corrected by admin");
        derive(phase);
        break;
      }
      // The admin closes the application by its stage alone: its phases and sessions stay as they are
      case "adminClose":
        if (OPEN_STAGES.includes(app.stage)) states.add("application closed by admin");
        moveTo("rejected");
        break;
      case "adminReopen":
      case "adminDropFeedback": {
        const completed = phase?.sessions.filter((x) => x.status === "completed") ?? [];
        if (!phase || completed.length === 0) break;
        const target = completed[completed.length - 1 - (command.pick % completed.length)]!;
        if (!target.submitted.includes(command.who)) break;
        target.submitted = target.submitted.filter((id) => id !== command.who);
        states.add(command.op === "adminReopen" ? "feedback reopened by admin" : "feedback deleted by admin");
        if (decided) states.add("decided phase corrected by admin");
        derive(phase);
        break;
      }
    }
    results.push(result);
    if (state.apps.every((a) => a.stage === "in_phases")) states.add("two applications in phases");
    views.push(state.apps.map((a) => viewOf(state, a)));
  }

  return { views, states: [...states], results };
}

// ---------------------------------------------------------------- driver

const NAMES: Record<string, string> = { owner: "Anna", u1: "Marco", u2: "Giulia", u3: "Luca" };
const actorOf = (userId: string) => ({ userId, role: "user" as const });
/** The admin who makes the corrections, with the reason every correction needs */
const ADMIN = "adm";
const CORRECTION = { actor: { userId: ADMIN, role: "admin" as const }, reason: "Correzione dell'amministratore" };
const POSITION = "pos1";
let clock = 0;

function seed(history: History) {
  clock = 0;
  const inTriage = (i: number) => history.triage[i] || history.phases === 0;
  memoryPrisma.load({
    user: [
      ...Object.entries(NAMES).map(([id, name]) => ({ id, name, banned: false, emailVerified: true })),
      { id: ADMIN, name: "Ada", actor: "admin", banned: false, emailVerified: true },
    ],
    candidate: APPS.map((_, i) => ({ id: `c${i + 1}`, firstName: ["Carla", "Dario"][i], lastName: "Neri", doNotContact: false })),
    reason: [{ id: "r1", label: "Non adatto", isActive: true }],
    position: [{ id: POSITION, title: "Dev", ownerId: OWNER, engagementType: "internal", status: "open" }],
    positionPhase: Array.from({ length: history.phases }, (_, i) => ({ id: `p${i + 1}`, positionId: POSITION, name: `Fase ${i + 1}`, type: "technical", order: i + 1 })),
    application: APPS.map((id, i) => ({ id, candidateId: `c${i + 1}`, positionId: POSITION, stage: inTriage(i) ? "triage" : "in_phases", decision: null, createdAt: new Date(i), stageChangedAt: new Date() })),
    applicationPhase: APPS.flatMap((id, i) => (inTriage(i) ? [] : [{ id: `ap-${id}`, applicationId: id, positionPhaseId: "p1", status: "pending" }])),
  });
}

type Db = ReturnType<typeof memoryPrisma.snapshot>;

/** An application's current phase and its sessions, read off the rows the way the rules define it */
function currentPhaseRow(db: Db, appId: string) {
  const orderOf = (id: unknown) => db.positionPhase!.find((p) => p.id === id)!.order as number;
  const phases = (db.applicationPhase ?? [])
    .filter((p) => p.applicationId === appId)
    .sort((a, b) => orderOf(a.positionPhaseId) - orderOf(b.positionPhaseId));
  const phase = phases.find((p) => p.status !== "advanced") ?? phases.at(-1);
  const sessions = (db.phaseSession ?? [])
    .filter((x) => phase !== undefined && x.applicationPhaseId === phase.id)
    .sort((a, b) => (a.scheduledAt as Date).getTime() - (b.scheduledAt as Date).getTime());
  return { phase, sessions };
}

/** `phaseStatus`: what an accepted command returns as the phase's status, when it returns one */
type Outcome = { accepted: boolean; error?: string; crash?: boolean; phaseStatus?: unknown };

/** An odd pick targets an earlier phase already advanced, as a stale page would */
function stalePhase(command: Command, current: Record<string, unknown>) {
  if (command.pick % 2 === 0) return undefined;
  const db = memoryPrisma.snapshot();
  return (db.applicationPhase ?? []).find((p) => p.applicationId === APPS[command.app] && p.id !== current.id && p.status === "advanced");
}

async function attempt(run: () => Promise<unknown>): Promise<Outcome> {
  try {
    const value = await run();
    return value !== null && typeof value === "object" && "phaseStatus" in value ? { accepted: true, phaseStatus: value.phaseStatus } : { accepted: true };
  } catch (error) {
    return { accepted: false, error: String((error as Error).message ?? error), crash: !(error instanceof UserError) };
  }
}

const nextWhen = () => new Date(Date.UTC(2026, 11, 1, 8) + (clock += 1) * 3_600_000).toISOString();
const SKIPPED = { skipped: true } as const;

async function runCommand(command: Command): Promise<Outcome | typeof SKIPPED> {
  const appId = APPS[command.app]!;
  const db = memoryPrisma.snapshot();
  const { phase, sessions } = currentPhaseRow(db, appId);
  const latest = sessions.at(-1);
  const owner = actorOf(OWNER);
  // Start and complete belong to the panel (decision 11, 2026-12-12): the first interviewer runs them
  const conductor = actorOf((db.sessionInterviewer?.find((row) => row.sessionId === latest?.id)?.userId as string | undefined) ?? OWNER);
  const admin = memoryPrisma.client as unknown as Parameters<typeof adminDeleteSession>[0];
  switch (command.op) {
    case "schedule":
      return phase ? attempt(() => scheduleSession(owner, { applicationPhaseId: (stalePhase(command, phase) ?? phase).id as string, scheduledAt: nextWhen(), durationMinutes: 60, interviewerIds: command.panel })) : SKIPPED;
    case "start":
      return latest ? attempt(() => startSession(conductor, { sessionId: latest.id as string })) : SKIPPED;
    case "complete":
      return latest ? attempt(() => completeSession(conductor, { sessionId: latest.id as string })) : SKIPPED;
    case "cancel":
      return latest ? attempt(() => cancelSession(owner, { sessionId: latest.id as string })) : SKIPPED;
    case "noShow":
      return latest ? attempt(() => markSessionNoShow(owner, { sessionId: latest.id as string })) : SKIPPED;
    case "submit": {
      const completed = sessions.filter((x) => x.status === "completed");
      const target = completed.length > 0 ? completed[completed.length - 1 - (command.pick % completed.length)] : latest;
      return target ? attempt(() => submitFeedback(actorOf(command.who), { sessionId: target.id as string, opinion: "yes", items: [] })) : SKIPPED;
    }
    case "advance":
      return phase ? attempt(() => advanceApplicationPhase(owner, { applicationPhaseId: phase.id as string })) : SKIPPED;
    case "stop":
      return attempt(() => stopApplication(owner, { applicationId: appId, reasonId: "r1" }));
    case "final":
      return attempt(() => recordFinalDecision(owner, { applicationId: appId, outcome: "hired" }));
    case "addPhase":
      return attempt(() => addPositionPhase(owner, POSITION, { name: "Fase aggiunta", type: "technical" }));
    case "triage":
      return attempt(() => triageApplication(owner, { applicationId: appId, outcome: "in_selection" }));
    case "discard":
      return attempt(() => triageApplication(owner, { applicationId: appId, outcome: "rejected", reasonId: "r1" }));
    case "adminDelete":
    case "adminStatus": {
      const target = sessions[sessions.length - 1 - (command.pick % Math.max(sessions.length, 1))];
      if (!target) return SKIPPED;
      const id = target.id as string;
      return command.op === "adminDelete"
        ? attempt(() => adminDeleteSession(admin, CORRECTION, id))
        : attempt(() =>
            adminUpdateSession(admin, CORRECTION, id, {
              scheduledAt: (target.scheduledAt as Date).toISOString(),
              durationMinutes: target.durationMinutes as number,
              meetingUrl: (target.meetingUrl as string | null) ?? null,
              status: command.status,
            }),
          );
    }
    case "adminClose": {
      const row = db.application!.find((a) => a.id === appId)!;
      return attempt(() =>
        adminUpdateApplication(admin, CORRECTION, appId, {
          stage: "rejected",
          triageReasonId: (row.triageReasonId as string | null | undefined) ?? null,
          triageNote: (row.triageNote as string | null | undefined) ?? null,
          practicalInfo: null,
        }),
      );
    }
    case "adminReopen":
    case "adminDropFeedback": {
      const completed = sessions.filter((x) => x.status === "completed");
      const target = completed[completed.length - 1 - (command.pick % Math.max(completed.length, 1))];
      const feedback = target && db.sessionFeedback?.find((f) => f.sessionId === target.id && f.interviewerId === command.who);
      if (!feedback) return SKIPPED;
      const id = feedback.id as string;
      return command.op === "adminReopen"
        ? attempt(() => adminUpdateFeedback(admin, CORRECTION, id, { opinion: "yes", notes: null, exerciseOutcome: null, reopen: true }))
        : attempt(() => adminDeleteFeedback(admin, CORRECTION, id));
    }
  }
}

/** Tries the action the board names on a copy of the database, then puts the database back */
async function tryTurn(appId: string, turn: Turn): Promise<Outcome> {
  if (!turn) return { accepted: false, error: "no turn" };
  const saved = memoryPrisma.snapshot();
  const { phase, sessions } = currentPhaseRow(saved, appId);
  const owner = actorOf(OWNER);
  try {
    switch (turn.action) {
      case "triage":
        return await attempt(() => triageApplication(owner, { applicationId: appId, outcome: "in_selection" }));
      case "aggiungere le fasi":
        return await attempt(() => addPositionPhase(owner, POSITION, { name: "Prima fase", type: "screening" }));
      case "avanti o stop":
        if (!phase) return { accepted: false, error: "no current phase" };
        return await attempt(() => advanceApplicationPhase(owner, { applicationPhaseId: phase.id as string }));
      case "decisione finale":
        return await attempt(() => recordFinalDecision(owner, { applicationId: appId, outcome: "hired" }));
      case "pianificare la sessione":
        if (!phase) return { accepted: false, error: "no current phase" };
        return await attempt(() => scheduleSession(owner, { applicationPhaseId: phase.id as string, scheduledAt: nextWhen(), durationMinutes: 60, interviewerIds: ["u1"] }));
      case "sessione": {
        const active = sessions.find((x) => ACTIVE.includes(x.status as string));
        if (!active) return { accepted: false, error: "no active session" };
        const run = active.status === "scheduled" ? startSession : completeSession;
        return await attempt(() => run(actorOf(turn.people[0]!), { sessionId: active.id as string }));
      }
      case "riscontro": {
        for (const person of turn.people) {
          const owed = sessions.find(
            (x) =>
              x.status === "completed" &&
              (saved.sessionInterviewer ?? []).some((i) => i.sessionId === x.id && i.userId === person) &&
              !(saved.sessionFeedback ?? []).some((f) => f.sessionId === x.id && f.interviewerId === person && f.status === "submitted"),
          );
          if (!owed) return { accepted: false, error: `${person} owes no feedback in the current phase` };
          const outcome = await attempt(() => submitFeedback(actorOf(person), { sessionId: owed.id as string, opinion: "yes", items: [] }));
          if (!outcome.accepted) return outcome;
        }
        return { accepted: true };
      }
      default:
        return { accepted: false, error: `no service for "${turn.action}"` };
    }
  } finally {
    memoryPrisma.load(saved);
  }
}

type FeedbackRow = { sessionId: string; interviewerId: string; sessionStatus: string; current: boolean; phaseStatus: string };
type Observed = View & { targets: boolean; feedbackRows: FeedbackRow[]; probe: Outcome };
type ViewObservation = Observed | { error: string };

async function observeViews(): Promise<ViewObservation[]> {
  const db = memoryPrisma.snapshot();
  const cards = await getApplicationsByPosition(POSITION);
  const center = await getActionCenterData();
  const views: ViewObservation[] = [];
  for (const appId of APPS) {
    const { phase, sessions } = currentPhaseRow(db, appId);
    const card = cards.find((c) => c.applicationId === appId);
    if (!card) {
      views.push({ error: `the board has no card for ${appId}` });
      continue;
    }
    const feedbackRows = center.feedbackToWrite
      .filter((row) => row.applicationId === appId)
      .map((row) => {
        const session = db.phaseSession!.find((x) => x.id === row.sessionId)!;
        const phaseRow = db.applicationPhase!.find((p) => p.id === session.applicationPhaseId)!;
        return {
          sessionId: row.sessionId,
          interviewerId: row.interviewerId,
          sessionStatus: session.status as string,
          current: phaseRow.id === phase?.id,
          phaseStatus: phaseRow.status as string,
        };
      });
    const turn: Turn = card.turn ? { action: card.turn.action, people: sorted(card.turn.people.map((p) => p.id)) } : null;
    const orderOf = (id: unknown) => db.positionPhase!.find((p) => p.id === id)!.order as number;
    const phaseRows = (db.applicationPhase ?? []).filter((p) => p.applicationId === appId).sort((a, b) => orderOf(a.positionPhaseId) - orderOf(b.positionPhaseId));
    const changed = ((db.application!.find((a) => a.id === appId)!.stageChangedAt as Date).getTime() - BASE) / MINUTE - 1;
    // Resolve opaque database ids against the rows they must address. Membership
    // alone misses an action routed to another owner, phase or interview.
    const assigned = [...center.triage, ...center.readyForDecision, ...center.withoutSession, ...center.finalDecisions]
      .filter((row) => row.applicationId === appId);
    const targets =
      assigned.every((row) => row.ownerId === OWNER && row.positionId === POSITION) &&
      [...center.readyForDecision, ...center.withoutSession]
        .filter((row) => row.applicationId === appId)
        .every((row) => row.applicationPhaseId === phase?.id) &&
      center.upcomingSessions.filter((row) => row.applicationId === appId)
        .every((row) => sessions.some((session) => session.id === row.sessionId && session.status === row.status)) &&
      (phase ? card.currentPhase !== null && card.currentPhase.applicationPhaseId === phase.id &&
        card.currentPhase.positionPhaseId === phase.positionPhaseId && card.currentPhase.status === phase.status
        : card.currentPhase === null) &&
      card.finalPending === (turn?.action === "decisione finale") &&
      (card.turn === null || card.turn.people.every((person) => person.name === NAMES[person.id]));
    views.push({
      targets,
      stage: card.stage,
      stageChangedAt: changed === -1 ? null : changed,
      status: (phase?.status as string | undefined) ?? null,
      sessions: sessions.map((x) => x.status as string),
      phaseSessions: phaseRows.map((p) => (db.phaseSession ?? []).filter((x) => x.applicationPhaseId === p.id).length),
      turn,
      queues: {
        triage: center.triage.some((row) => row.applicationId === appId),
        ready: center.readyForDecision.some((row) => row.applicationId === appId),
        final: center.finalDecisions.some((row) => row.applicationId === appId),
        without: center.withoutSession.some((row) => row.applicationId === appId),
        upcoming: sorted(center.upcomingSessions.filter((row) => row.applicationId === appId).flatMap((row) => row.interviewerIds)),
        feedback: sorted(feedbackRows.filter((row) => row.sessionStatus === "completed").map((row) => row.interviewerId)),
        feedbackLive: sorted(feedbackRows.filter((row) => row.sessionStatus === "in_progress").map((row) => row.interviewerId)),
      },
      feedbackRows,
      probe: await tryTurn(appId, turn),
    });
  }
  return views;
}

/** The clock: the seed at BASE, step i one minute per step later, so a stored time names its step */
const BASE = Date.UTC(2026, 10, 1);
const MINUTE = 60_000;

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(BASE);
  try {
    seed(plan.history);
    for (const [i, command] of plan.commands.entries()) {
      vi.setSystemTime(BASE + (i + 1) * MINUTE);
      observe(`step ${i}`, { command, outcome: await runCommand(command) });
      let views: ViewObservation[];
      try {
        views = await observeViews();
      } catch (error) {
        views = APPS.map(() => ({ error: `reading the board or Le mie azioni threw: ${String((error as Error).message ?? error)}` }));
      }
      for (const [a, view] of views.entries()) observe(`view ${i} ${APPS[a]}`, view);
    }
  } finally {
    vi.useRealTimers();
  }
}

/** Every view of the trace, with the step index and the application index it belongs to */
const viewsOf = (trace: ReadonlyArray<Observation>) =>
  trace
    .filter((o) => o.checkpoint.startsWith("view "))
    .map((o) => {
      const [, step, appId] = o.checkpoint.split(" ");
      return { checkpoint: o.checkpoint, step: Number(step), app: APPS.indexOf(appId as (typeof APPS)[number]), view: o.value as ViewObservation };
    });

/** A crash (an error that is not a UserError) or a view that could not be read is never allowed */
function broken(trace: ReadonlyArray<Observation>, law: string): Verdict | undefined {
  const crash = trace.find((o) => o.checkpoint.startsWith("step ") && (o.value as { outcome: Outcome }).outcome.crash);
  if (crash) return violation(crash.checkpoint, `crashed: ${(crash.value as { outcome: Outcome }).outcome.error}`, law);
  const unreadable = viewsOf(trace).find((v) => "error" in v.view);
  if (unreadable) return violation(unreadable.checkpoint, (unreadable.view as { error: string }).error, law);
  return undefined;
}

// ---------------------------------------------------------------- checks, one per law

const LAW_AGREE = "turn agreement";
function checkAgreement(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  const failed = broken(trace, LAW_AGREE);
  if (failed) return failed;
  for (const { checkpoint, step, app, view } of viewsOf(trace)) {
    const seen = view as Observed;
    const want = expected.views[step]![app]!;
    const verdict =
      differs(`${checkpoint} stage`, LAW_AGREE, seen.stage, want.stage) ??
      differs(`${checkpoint} stage changed at step`, LAW_AGREE, seen.stageChangedAt, want.stageChangedAt) ??
      differs(`${checkpoint} phase status`, LAW_AGREE, seen.status, want.status) ??
      differs(`${checkpoint} sessions`, LAW_AGREE, seen.sessions, want.sessions) ??
      differs(`${checkpoint} sessions per phase`, LAW_AGREE, seen.phaseSessions, want.phaseSessions) ??
      differs(`${checkpoint} action targets`, LAW_AGREE, seen.targets, true) ??
      differs(`${checkpoint} board turn`, LAW_AGREE, seen.turn, want.turn) ??
      differs(`${checkpoint} Le mie azioni`, LAW_AGREE, seen.queues, want.queues);
    if (verdict) return verdict;
  }
  return pass;
}


const LAW_STUCK = "never stuck";
function checkNeverStuck(_plan: Plan, trace: ReadonlyArray<Observation>): Verdict {
  const failed = broken(trace, LAW_STUCK);
  if (failed) return failed;
  for (const { checkpoint, view } of viewsOf(trace)) {
    const seen = view as Observed;
    if (!OPEN_STAGES.includes(seen.stage)) continue;
    if (!seen.turn) return violation(checkpoint, "the application is open and its next turn names nobody", LAW_STUCK);
    if (!seen.probe.accepted)
      return violation(checkpoint, `the turn is "${seen.turn.action}" but the service refuses it: ${seen.probe.error}`, LAW_STUCK);
  }
  return pass;
}

const LAW_SETTLE = "feedback settles";
function checkFeedbackSettles(_plan: Plan, trace: ReadonlyArray<Observation>): Verdict {
  const failed = broken(trace, LAW_SETTLE);
  if (failed) return failed;
  for (const { checkpoint, view } of viewsOf(trace)) {
    const seen = view as Observed;
    const stale = seen.feedbackRows.find((row) => !row.current || row.phaseStatus === "advanced" || row.phaseStatus === "stopped");
    if (stale)
      return violation(
        checkpoint,
        `feedbackToWrite asks ${stale.interviewerId} for session ${stale.sessionId}, whose phase is ${stale.current ? "current" : "not current"} and ${stale.phaseStatus}`,
        LAW_SETTLE,
      );
  }
  return pass;
}

const LAW_RESULT = "feedback result";
function checkFeedbackResult(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  const failed = broken(trace, LAW_RESULT);
  if (failed) return failed;
  for (const o of trace) {
    if (!o.checkpoint.startsWith("step ")) continue;
    const want = expected.results[Number(o.checkpoint.slice(5))];
    if (want === null || want === undefined) continue;
    const { outcome } = o.value as { outcome: Outcome };
    const verdict =
      differs(`${o.checkpoint} accepted`, LAW_RESULT, outcome.accepted, true) ?? differs(`${o.checkpoint} phase status returned`, LAW_RESULT, outcome.phaseStatus, want);
    if (verdict) return verdict;
  }
  return pass;
}

// ---------------------------------------------------------------- calibrations: wrong answers each law must reject

const editView = (trace: ReadonlyArray<Observation>, pick: (view: Observed) => boolean, edit: (view: Observed) => Observed) => {
  let done = false;
  return trace.map((o) => {
    if (done || !o.checkpoint.startsWith("view ") || "error" in (o.value as ViewObservation) || !pick(o.value as Observed)) return o;
    done = true;
    return { ...o, value: edit(o.value as Observed) };
  });
};

const common = {
  histories,
  resolve,
  model: (plan: Plan) => model(plan),
  reached: (_plan: Plan, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states,
  driver,
};

describe("whose turn on an application", () => {
  oracleProperty({
    ...common,
    owns: [
      "lib/utils/next-turn.ts#nextTurn",
      "lib/services/application-phases.ts#refreshPhaseStatus",
      "lib/services/application-phases.ts#advanceApplicationPhase",
      "lib/services/application-phases.ts#stopApplication",
      "lib/services/application-decisions.ts#recordFinalDecision",
      "lib/services/applications.ts#triageApplication",
      "lib/services/position-phases.ts#addPositionPhase",
      "lib/services/sessions.ts#scheduleSession",
      "lib/services/sessions.ts#startSession",
      "lib/services/sessions.ts#completeSession",
      "lib/services/sessions.ts#cancelSession",
      "lib/services/sessions.ts#markSessionNoShow",
      "lib/data/applications.ts#getApplicationsByPosition",
      "lib/data/applications.ts#getActionCenterData",
      "lib/services/active-session.ts",
      "lib/services/admin-corrections.ts#adminUpdateSession",
      "lib/services/admin-corrections.ts#adminDeleteSession",
      "lib/services/admin-corrections.ts#adminUpdateFeedback",
      "lib/services/admin-corrections.ts#adminDeleteFeedback",
    ],
    id: "application-turn/agreement",
    law: {
      statement:
        "After every step of a history, admin corrections of a session, a feedback or the application's stage included, for each application, the stage, the phase status, the board's next turn and the queues of 'Le mie azioni' are the ones the rules give, the sessions of the current phase have the statuses the commands gave them (stop cancels the open one, and an admin correction that would leave the phase with two active sessions is refused), every phase holds only the sessions scheduled into it while the application was open, and the stage's change time is the step that last changed it (a closed application takes no final decision): triage (or aggiungere le fasi on an empty path) in triage (triage queue), avanti o stop once every completed session of the phase has all its feedback (readyForDecision), riscontro for whoever owes feedback on any completed session of the phase, sessione for the panel of the active session (upcomingSessions), pianificare la sessione otherwise (withoutSession), decisione finale after the last phase (finalDecisions), nothing once closed; feedbackToWrite holds the feedback owed in the undecided current phase and the panel of a session in progress.",
      authority: AUTHORITY,
      limits: "One position, two applications, three interviewers; no reschedule or exercise; admin corrections of sessions and feedback of the current phase and the closing of the application's stage, not its reopening nor the direct edit of a phase's status; the data functions run without their cache.",
    },
    check: checkAgreement,
    calibrations: [
      {
        name: "avanti offered while an older interview owes feedback",
        law: LAW_AGREE,
        history: { constructed: "older interview with feedback missing" },
        corrupt: (trace) =>
          editView(trace, (v) => v.turn?.action === "riscontro", (v) => ({ ...v, status: "awaiting_decision", turn: { action: "avanti o stop", people: [OWNER] } })),
      },
      {
        name: "ready for decision missing from Le mie azioni",
        law: LAW_AGREE,
        history: { constructed: "two phases to the final decision" },
        corrupt: (trace) => editView(trace, (v) => v.queues.ready, (v) => ({ ...v, queues: { ...v.queues, ready: false } })),
      },
      {
        name: "status kept after the admin deletes the only session",
        law: LAW_AGREE,
        history: { constructed: "admin deletes the only scheduled session" },
        corrupt: (trace) =>
          editView(trace, (v) => v.sessions.length === 0 && v.turn?.action === "pianificare la sessione", (v) => ({ ...v, status: "session_planned", queues: { ...v.queues, without: false } })),
      },
      {
        name: "triage card missing from Le mie azioni",
        law: LAW_AGREE,
        history: { constructed: "triage on an empty path" },
        corrupt: (trace) => editView(trace, (v) => v.queues.triage, (v) => ({ ...v, queues: { ...v.queues, triage: false } })),
      },
    ],
  });

  oracleProperty({
    ...common,
    owns: [
      "lib/utils/next-turn.ts#nextTurn",
      "lib/services/application-phases.ts#refreshPhaseStatus",
      "lib/services/application-phases.ts#advanceApplicationPhase",
      "lib/services/application-phases.ts#stopApplication",
      "lib/services/application-decisions.ts#recordFinalDecision",
      "lib/services/applications.ts#triageApplication",
      "lib/services/position-phases.ts#addPositionPhase",
      "lib/services/sessions.ts#scheduleSession",
      "lib/services/sessions.ts#startSession",
      "lib/services/sessions.ts#completeSession",
      "lib/services/sessions.ts#cancelSession",
      "lib/services/sessions.ts#markSessionNoShow",
      "lib/data/applications.ts#getApplicationsByPosition",
      "lib/data/applications.ts#getActionCenterData",
      "lib/services/admin-corrections.ts#adminUpdateSession",
      "lib/services/admin-corrections.ts#adminDeleteSession",
      "lib/services/admin-corrections.ts#adminUpdateFeedback",
      "lib/services/admin-corrections.ts#adminDeleteFeedback",
    ],
    id: "application-turn/never-stuck",
    law: {
      statement:
        "While an application is open (in triage or in its phases), the board's next turn names someone, and the service accepts the action it names (triage, adding the first phase, avanti, the final decision, scheduling, starting or completing the session, submitting the owed feedback).",
      authority: AUTHORITY,
      limits: "The action is tried on a copy of the database after each step; avanti stands for 'avanti o stop'.",
    },
    check: checkNeverStuck,
    calibrations: [
      {
        name: "final decision refused",
        law: LAW_STUCK,
        history: { constructed: "two phases to the final decision" },
        corrupt: (trace) =>
          editView(trace, (v) => v.turn?.action === "decisione finale", (v) => ({ ...v, probe: { accepted: false, error: "La candidatura non ha concluso tutte le fasi" } })),
      },
      {
        name: "open application with no turn",
        law: LAW_STUCK,
        history: { constructed: "panel of two, one feedback in" },
        corrupt: (trace) => editView(trace, (v) => v.stage === "in_phases", (v) => ({ ...v, turn: null })),
      },
    ],
  });

  oracleProperty({
    ...common,
    owns: [
      "lib/utils/next-turn.ts#nextTurn",
      "lib/services/application-phases.ts#refreshPhaseStatus",
      "lib/services/application-phases.ts#advanceApplicationPhase",
      "lib/services/application-phases.ts#stopApplication",
      "lib/services/application-decisions.ts#recordFinalDecision",
      "lib/services/applications.ts#triageApplication",
      "lib/services/position-phases.ts#addPositionPhase",
      "lib/services/sessions.ts#scheduleSession",
      "lib/services/sessions.ts#startSession",
      "lib/services/sessions.ts#completeSession",
      "lib/services/sessions.ts#cancelSession",
      "lib/services/sessions.ts#markSessionNoShow",
      "lib/data/applications.ts#getApplicationsByPosition",
      "lib/data/applications.ts#getActionCenterData",
      "lib/services/admin-corrections.ts#adminUpdateSession",
      "lib/services/admin-corrections.ts#adminDeleteSession",
      "lib/services/admin-corrections.ts#adminUpdateFeedback",
      "lib/services/admin-corrections.ts#adminDeleteFeedback",
    ],
    id: "application-turn/feedback-settles",
    law: {
      statement:
        "A feedbackToWrite row of an open application is always for a session of its current phase, before that phase is advanced or stopped: once the decision the feedback was for is taken, nobody is asked for it.",
      authority: AUTHORITY,
      limits: "Rows of closed applications are left out by the query itself and are not judged.",
    },
    check: checkFeedbackSettles,
    calibrations: [
      {
        name: "feedback still asked after avanti",
        law: LAW_SETTLE,
        history: { constructed: "two phases to the final decision" },
        corrupt: (trace) =>
          editView(trace, (v) => v.status === "pending" && v.stage === "in_phases", (v) => ({
            ...v,
            feedbackRows: [...v.feedbackRows, { sessionId: "old", interviewerId: "u1", sessionStatus: "completed", current: false, phaseStatus: "advanced" }],
          })),
      },
    ],
  });
});

describe("what a feedback returns", () => {
  oracleProperty({
    ...common,
    owns: ["lib/services/session-feedback.ts#submitFeedback", "lib/services/application-phases.ts#refreshPhaseStatus"],
    id: "application-turn/feedback-result",
    law: {
      statement: "For every feedback accepted, the service returns the phase's status after it: the one the flow gives for its sessions and feedback, or the phase's own status once it is advanced or stopped.",
      authority: AUTHORITY,
      limits: "Only the phase status of the result is judged; the ids it returns are not.",
    },
    check: checkFeedbackResult,
    calibrations: [
      {
        name: "a late feedback reporting a stopped phase as waiting",
        law: LAW_RESULT,
        history: { constructed: "admin corrects a stopped phase" },
        corrupt: (trace) => trace.map((o) => (o.checkpoint === "step 5" ? { ...o, value: { ...(o.value as object), outcome: { accepted: true, phaseStatus: "awaiting_decision" } } } : o)),
      },
      {
        name: "a feedback returning no status",
        law: LAW_RESULT,
        history: { constructed: "panel of two, one feedback in" },
        corrupt: (trace) =>
          trace.map((o) =>
            o.checkpoint.startsWith("step ") && (o.value as { command: Command }).command.op === "submit" ? { ...o, value: { ...(o.value as object), outcome: { accepted: true } } } : o,
          ),
      },
    ],
  });
});

describe("reads of turn", () => {
  oracleProperty({
    owns: [
      "lib/data/applications.ts#getActionCenterData",
      "lib/data/applications.ts#getApplicationsByPosition",
      "lib/services/admin-corrections.ts#adminDeleteFeedback",
      "lib/services/admin-corrections.ts#adminDeleteSession",
      "lib/services/admin-corrections.ts#adminUpdateFeedback",
      "lib/services/admin-corrections.ts#adminUpdateSession",
      "lib/services/application-decisions.ts#recordFinalDecision",
      "lib/services/application-phases.ts#advanceApplicationPhase",
      "lib/services/application-phases.ts#refreshPhaseStatus",
      "lib/services/application-phases.ts#stopApplication",
      "lib/services/applications.ts#triageApplication",
      "lib/services/position-phases.ts#addPositionPhase",
      "lib/services/sessions.ts#scheduleSession",
      "lib/utils/next-turn.ts#nextTurn",
    ],
    ...projectedReads({
      id: "turn/projected-reads",
      histories,
      resolve,
      driver,
      wholeRows: { "lib/services/history.ts#rowsOf": "records every column of the rows a correction can change, so undo can restore them" },
    }),
    check: checkProjectedReads,
  });
});
