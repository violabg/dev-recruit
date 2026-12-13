/**
 * This oracle owns the admin's guided corrections of an application (undo a
 * stop, undo the final decision, reopen a feedback, go back to an earlier
 * phase) and the notice each correction leaves to the position's
 * responsible, checked on the application, its phases, sessions and feedback
 * after each correction and on what `getCorrectionNotices` returns to each
 * user. It owns the guided corrections of lib/services/admin-corrections.ts,
 * `markCorrectionSeen` and lib/data/history.ts.
 *
 * ```ts
 * adminUndoPhaseStop(db, by, "apA2")   // → phase without outcome, awaiting the decision again; application "in fasi"
 * adminUndoFinalDecision(db, by, "appC") // → no decision, application "in fasi"; the last phase stays advanced
 * adminReopenFeedback(db, by, "fD2a")  // → draft with no submission time; the phase waits for the feedback again
 * adminReopenFeedback(db, by, "fA1")   // → refused: "Annulla prima la decisione della fase"
 * adminBackToPhase(db, by, "apD1")     // → apD2 gone with its sessions and feedback; apD1 decided again
 * adminReopenEvaluation(db, by, "ev-sD2") // → the final evaluation of sD2's exercise gone; the panel completes it again
 * getCorrectionNotices("olga")         // → the corrections of Olga's applications she has not marked as seen
 * ```
 *
 * Why does undoing a stop not always bring the phase back to "awaiting the
 * decision"? Because the phase status follows its sessions: a stop made while
 * the session was still planned cancelled it, so the phase goes back to
 * pending, with no session; only completed sessions with every feedback sent
 * make it await the decision. Resetting the status to a fixed value gets
 * this wrong.
 *
 * Three parts decide every correction: the decision it undoes (a phase
 * outcome, the final decision, a sent feedback), the phase status that
 * follows from the sessions and feedback that remain, and the application's
 * stage. The laws, from the decisions by Paolo Bernardini (GitHub violabg),
 * 2026-12-12 (next-steps/PERMISSIONS_DECISIONS.md, decision 17, laws S4 and
 * S5 with the answers to questions 1, 2 and 4). Guided corrections: undoing
 * a stop clears the phase's outcome, reason, note, author and date, gives
 * the phase the status its sessions give, and returns the application to
 * "in fasi"; undoing the final decision clears every decision field, author
 * and date included, returns the application to "in fasi" and leaves the
 * phases as they are; reopening a sent feedback makes it a draft with no
 * submission time and gives the phase the status its sessions give, and is
 * refused with "Annulla prima la decisione della fase" when the phase was
 * already advanced or stopped; going back to an advanced phase deletes the
 * later phases with their sessions and feedback, clears that phase's outcome
 * as undoing a stop does, returns the application to "in fasi", and is
 * refused with "Annulla prima la decisione finale" while a final decision
 * stands; reopening the final evaluation of a session's exercise (decision
 * 13, "Admin may reopen a final evaluation") deletes it, is refused the same
 * way once the phase is decided, and is refused for an evaluation of a CV. The stage's date moves only when the stage changes, and an
 * accepted guided correction returns the ids the admin actions refresh
 * (application, candidate, position; for a feedback also its session, phase
 * and own id: decision of 2026-12-13 extending the refs law to every admin
 * correction). Each is refused, writing nothing, on an id that does not
 * exist or when there is nothing to undo. Notices: every correction of an
 * application is shown to the responsible of its position, newest first,
 * until that responsible marks it as seen; nobody else sees it or may mark
 * it.
 *
 * How the oracle knows. The model holds five applications, each in a
 * different state, as plain rows, applies each correction by the decisions
 * above, and derives the phase status by the rule of refreshPhaseStatus's
 * documentation. The driver runs the real services on the in-memory database
 * (tests/mocks/memory-prisma.ts) and reads back the applications and every
 * user's notices after each step.
 *
 * Limits: corrections are made by an admin with a reason (the history oracle
 * judges the others); the exercise attempt is not judged, and of an
 * evaluation only whether it exists.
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

import { getCorrectionNotices } from "@/lib/data/history";
import {
  adminBackToPhase,
  adminReopenEvaluation,
  adminReopenFeedback,
  adminUndoFinalDecision,
  adminUndoPhaseStop,
  adminUpdatePosition,
} from "@/lib/services/admin-corrections";
import { markCorrectionSeen } from "@/lib/services/history";
import { UserError } from "@/lib/services/user-error";

const AUTHORITY =
  "Decision by Paolo Bernardini (GitHub violabg), 2026-12-12, next-steps/PERMISSIONS_DECISIONS.md decision 17 (guided corrections keep application, phase, session and feedback consistent; notice to the responsible in Le mie azioni), laws S4 and S5 approved the same day with the answers: going back deletes the later phases; reopening the feedback of a decided phase is refused; the notice disappears with 'Visto'";

const NOT_FOUND = "Elemento non trovato";
const NOT_STOPPED = "La fase non è stata fermata";
const NO_DECISION = "La candidatura non ha una decisione finale";
const NOT_SENT = "Il riscontro non è stato inviato";
const PHASE_DECIDED = "Annulla prima la decisione della fase";
const NOT_EXERCISE = "Si riapre solo la valutazione di un esercizio";
const DECISION_STANDS = "Annulla prima la decisione finale";
const NOT_ADVANCED = "La fase non è conclusa con Avanti";
const CORRECTION_NOT_FOUND = "Correzione non trovata";
const NOT_RESPONSIBLE = "Solo il responsabile della posizione può segnarla come vista";
const SESSION_EXPIRED = "Sessione scaduta. Accedi di nuovo per continuare.";

// ---------------------------------------------------------------- the seed

const USERS = {
  ada: { name: "Ada Rossi", actor: "admin", banned: false },
  olga: { name: "Olga Neri", actor: "owner", banned: false },
  piero: { name: "Piero Bianchi", actor: "owner", banned: false },
  ivo: { name: "Ivo Gialli", actor: "interviewer", banned: false },
  luca: { name: "Luca Verdi", actor: "interviewer", banned: false },
  bina: { name: "Bina Bloccata", actor: "owner", banned: true },
} as const;
type UserId = keyof typeof USERS;
const READERS: UserId[] = ["olga", "piero", "ada", "ivo"];
const MARKERS: UserId[] = ["olga", "piero", "ada", "ivo", "bina"];
const POSITIONS = {
  pos1: { title: "Backend", ownerId: "olga" as const },
  pos2: { title: "Frontend", ownerId: "piero" as const },
} as const;
type PositionId = keyof typeof POSITIONS;
const POSITION_IDS = Object.keys(POSITIONS) as PositionId[];
const OWNER_OF = { pos1: "olga", pos2: "piero" } as const;
const CANDIDATES: Record<string, { firstName: string; lastName: string }> = {
  appA: { firstName: "Anna", lastName: "Verdi" },
  appB: { firstName: "Bruno", lastName: "Neri" },
  appC: { firstName: "Carlo", lastName: "Rossi" },
  appD: { firstName: "Dora", lastName: "Blu" },
  appE: { firstName: "Elena", lastName: "Gialli" },
};

type Feedback = { id: string; interviewer: string; status: "draft" | "submitted" };
/** `evaluation`: the session's exercise has its final evaluation */
type Session = { id: string; status: string; panel: string[]; feedback: Feedback[]; evaluation: boolean };
type Phase = { id: string; order: number; status: string; outcome: string | null; reasonId: string | null; note: string | null; decidedBy: string | null; decidedAt: number | null; sessions: Session[] };
type Application = {
  id: string;
  positionId: PositionId;
  stage: string;
  decision: string | null;
  decisionReasonId: string | null;
  decisionNote: string | null;
  decisionSalary: number | null;
  decisionContractType: string | null;
  decisionDailyRate: number | null;
  decisionDurationMonths: number | null;
  decidedBy: string | null;
  decidedAt: number | null;
  /** When the stage last changed */
  stageChangedAt: number | null;
  phases: Phase[];
};

const T0 = Date.UTC(2026, 11, 1, 9);
const sent = (id: string, interviewer = "ivo"): Feedback => ({ id, interviewer, status: "submitted" });
const session = (id: string, status: string, panel: string[], feedback: Feedback[], evaluation = false): Session => ({ id, status, panel, feedback, evaluation });
const phase = (id: string, order: number, status: string, sessions: Session[], decision: Partial<Phase> = {}): Phase => ({
  id, order, status, outcome: null, reasonId: null, note: null, decidedBy: null, decidedAt: null, sessions, ...decision,
});
const advanced = { outcome: "advance", decidedBy: "olga", decidedAt: T0 } as const;
const stopped = { outcome: "stop", reasonId: "r1", note: "Non adatto", decidedBy: "olga", decidedAt: T0 } as const;
const noDecision = {
  decision: null,
  decisionReasonId: null,
  decisionNote: null,
  decisionSalary: null,
  decisionContractType: null,
  decisionDailyRate: null,
  decisionDurationMonths: null,
  decidedBy: null,
  decidedAt: null,
};

/** Five applications, each in a state a guided correction starts from */
const SEED: Application[] = ([
  // Stopped in its second phase, after a completed interview
  { id: "appA", positionId: "pos1", stage: "rejected", ...noDecision, phases: [
    phase("apA1", 1, "advanced", [session("sA1", "completed", ["ivo"], [sent("fA1")])], advanced),
    phase("apA2", 2, "stopped", [session("sA2", "completed", ["ivo"], [sent("fA2")], true)], stopped),
  ] },
  // Stopped while its session was still planned: the session was cancelled
  { id: "appB", positionId: "pos1", stage: "rejected", ...noDecision, phases: [
    phase("apB1", 1, "stopped", [session("sB1", "cancelled", ["ivo"], [])], stopped),
  ] },
  // Hired after both phases, with every decision column populated so clearing them all is checked
  { id: "appC", positionId: "pos2", stage: "hired", decision: "hired", decisionReasonId: "r1", decisionNote: "Ottimo", decisionSalary: 40_000, decisionContractType: "CCNL", decisionDailyRate: 450, decisionDurationMonths: 6, decidedBy: "piero", decidedAt: T0, phases: [
    phase("apC1", 1, "advanced", [session("sC1", "completed", ["ivo"], [sent("fC1")])], { ...advanced, decidedBy: "piero" }),
    phase("apC2", 2, "advanced", [session("sC2", "completed", ["ivo"], [sent("fC2")])], { ...advanced, decidedBy: "piero" }),
  ] },
  // Second phase awaiting the decision, panel of two
  { id: "appD", positionId: "pos1", stage: "in_phases", ...noDecision, phases: [
    phase("apD1", 1, "advanced", [session("sD1", "completed", ["ivo"], [sent("fD1")])], advanced),
    phase("apD2", 2, "awaiting_decision", [session("sD2", "completed", ["ivo", "olga"], [sent("fD2a"), sent("fD2b", "olga")], true)]),
  ] },
  // First phase still waiting for one feedback
  { id: "appE", positionId: "pos2", stage: "in_phases", ...noDecision, phases: [
    phase("apE1", 1, "session_planned", [session("sE1", "completed", ["ivo", "luca"], [sent("fE1a"), { id: "fE1b", interviewer: "luca", status: "draft" }])]),
  ] },
] as Array<Omit<Application, "stageChangedAt">>).map((a) => ({ ...a, stageChangedAt: T0 }));

const PHASE_IDS = SEED.flatMap((a) => a.phases.map((p) => p.id));
const APPLICATION_IDS = SEED.map((a) => a.id);
const FEEDBACK_IDS = SEED.flatMap((a) => a.phases.flatMap((p) => p.sessions.flatMap((x) => x.feedback.map((f) => f.id))));
/** Final evaluations: of a session's exercise (`ev-<session>`), and of a CV, outside any session */
const CV_EVALUATION = "ev-cv";
const EVALUATION_IDS = [...SEED.flatMap((a) => a.phases.flatMap((p) => p.sessions.filter((x) => x.evaluation).map((x) => `ev-${x.id}`))), CV_EVALUATION];

function seed() {
  const phases = SEED.flatMap((a) => a.phases.map((p) => ({ a, p })));
  const sessions = phases.flatMap(({ p }) => p.sessions.map((x) => ({ p, x })));
  const at = (ms: number | null) => (ms === null ? null : new Date(ms));
  memoryPrisma.load({
    user: (Object.keys(USERS) as UserId[]).map((id) => ({ id, name: USERS[id].name, actor: USERS[id].actor, emailVerified: true, banned: USERS[id].banned })),
    reason: [{ id: "r1", label: "Non adatto", isActive: true }],
    position: POSITION_IDS.map((id) => ({ id, title: POSITIONS[id].title, ownerId: POSITIONS[id].ownerId, status: "open", engagementType: "internal", createdAt: new Date(T0) })),
    positionPhase: ["pos1", "pos2"].flatMap((positionId) => [1, 2].map((order) => ({ id: `${positionId}-${order}`, positionId, order, name: `Fase ${order}`, type: "technical" }))),
    candidate: SEED.map((a) => ({ id: `c-${a.id}`, firstName: CANDIDATES[a.id]!.firstName, lastName: CANDIDATES[a.id]!.lastName, email: `${a.id}@example.com`, doNotContact: false })),
    application: SEED.map(({ phases: _phases, decidedAt, ...a }) => ({
      ...a, candidateId: `c-${a.id}`, decidedAt: at(decidedAt),
      triageReasonId: null, triageNote: null, practicalInfo: null, stageChangedAt: new Date(T0), createdAt: new Date(T0),
    })),
    applicationPhase: phases.map(({ a, p }) => ({
      id: p.id, applicationId: a.id, positionPhaseId: `${a.positionId}-${p.order}`, status: p.status, outcome: p.outcome, reasonId: p.reasonId, note: p.note, decidedBy: p.decidedBy, decidedAt: at(p.decidedAt), enteredAt: new Date(T0),
    })),
    phaseSession: sessions.map(({ p, x }, i) => ({ id: x.id, applicationPhaseId: p.id, status: x.status, scheduledAt: new Date(T0 + i * 3_600_000), durationMinutes: 60, meetingUrl: null, sequence: 0, startedAt: null, endedAt: null, createdAt: new Date(T0) })),
    sessionInterviewer: sessions.flatMap(({ x }) => x.panel.map((userId) => ({ id: `${x.id}-${userId}`, sessionId: x.id, userId }))),
    sessionFeedback: sessions.flatMap(({ x }) => x.feedback.map((f) => ({ id: f.id, sessionId: x.id, interviewerId: f.interviewer, status: f.status, notes: null, exerciseOutcome: null, practicalInfo: null, submittedAt: f.status === "submitted" ? new Date(T0) : null, createdAt: new Date(T0) }))),
    exercise: [{ id: "ex1", title: "Esercizio", positionId: "pos1", createdBy: "olga", createdAt: new Date(T0) }],
    exerciseAttempt: sessions.filter(({ x }) => x.evaluation).map(({ x }) => ({ id: `at-${x.id}`, phaseSessionId: x.id, candidateId: "c-appA", exerciseId: "ex1", status: "completed", answers: null, token: `t-${x.id}`, createdAt: new Date(T0) })),
    evaluation: [
      ...sessions.filter(({ x }) => x.evaluation).map(({ x }) => ({ id: `ev-${x.id}`, title: "Esercizio", exerciseAttemptId: `at-${x.id}`, candidateId: null, positionId: null, evaluation: "Buono", strengths: [], weaknesses: [], exerciseScore: 70, answerEvaluations: null, createdBy: "ivo", createdAt: new Date(T0) })),
      { id: CV_EVALUATION, title: "CV", exerciseAttemptId: null, candidateId: "c-appA", positionId: "pos1", evaluation: "Adatto", strengths: [], weaknesses: [], exerciseScore: null, answerEvaluations: null, createdBy: "olga", createdAt: new Date(T0) },
    ],
    adminCorrection: [],
    positionTransfer: [],
  });
}

// ---------------------------------------------------------------- histories

const KINDS = ["undoStop", "undoDecision", "reopenFeedback", "backToPhase", "updatePosition", "markSeen", "reopenEvaluation"] as const;
type Kind = (typeof KINDS)[number];
type Step = { kind: number; target: number; reader: number };
type History = { steps: Step[] };

const historyArbitrary = fc.record({
  steps: fc.array(
    fc.record({
      kind: fc.integer({ min: 0, max: KINDS.length - 1 }),
      target: fc.integer({ min: 0, max: 10 }),
      reader: fc.integer({ min: 0, max: MARKERS.length - 1 }),
    }),
    { minLength: 1, maxLength: 10 },
  ),
});

/** `target` of markSeen is the n-th correction recorded so far */
type Command = { kind: Kind; id: string; entryIndex: number; reader: UserId; time: number };
type Plan = { history: History; commands: Command[] };

const pick = (ids: string[], n: number) => ids[n % (ids.length + 1)] ?? "missing";
function resolve(history: History): Plan {
  return {
    history,
    commands: history.steps.map((step, i) => {
      const kind = KINDS[step.kind]!;
      const ids = kind === "undoDecision" ? APPLICATION_IDS : kind === "reopenFeedback" ? FEEDBACK_IDS : kind === "updatePosition" ? POSITION_IDS : kind === "reopenEvaluation" ? EVALUATION_IDS : PHASE_IDS;
      return { kind, id: pick(ids, step.target), entryIndex: step.target, reader: MARKERS[step.reader]!, time: T0 + (i + 1) * 3_600_000 };
    }),
  };
}

const s = (kind: Kind, target: number, reader = 0): Step => ({ kind: KINDS.indexOf(kind), target, reader });
const phaseAt = (id: string) => PHASE_IDS.indexOf(id);
const feedbackAt = (id: string) => FEEDBACK_IDS.indexOf(id);

const constructed = [
  {
    name: "stops undone",
    enters: ["stop undone after a completed interview", "stop undone after a cancelled session", "undo stop refused: phase not stopped"],
    build: (): History => ({ steps: [s("undoStop", phaseAt("apA2")), s("undoStop", phaseAt("apB1")), s("undoStop", phaseAt("apD2"))] }),
  },
  {
    name: "final decision undone, then back",
    enters: ["final decision undone", "back refused: final decision stands", "undo decision refused: no decision", "back to an earlier phase", "stage already in phases, its date kept"],
    build: (): History => ({ steps: [s("backToPhase", phaseAt("apC1")), s("undoDecision", 2), s("undoDecision", 2), s("backToPhase", phaseAt("apC1"))] }),
  },
  {
    name: "feedback reopened",
    enters: ["feedback reopened", "reopen refused: phase decided", "reopen refused: not sent"],
    build: (): History => ({ steps: [s("reopenFeedback", feedbackAt("fD2a")), s("reopenFeedback", feedbackAt("fA1")), s("reopenFeedback", feedbackAt("fE1b")), s("reopenFeedback", feedbackAt("fD2a"))] }),
  },
  {
    name: "back over a stop, unknown ids",
    enters: ["back over a stopped phase", "back refused: phase not advanced", "unknown id refused"],
    build: (): History => ({ steps: [s("backToPhase", phaseAt("apA1")), s("backToPhase", phaseAt("apE1")), s("backToPhase", PHASE_IDS.length), s("undoDecision", APPLICATION_IDS.length), s("reopenFeedback", FEEDBACK_IDS.length)] }),
  },
  {
    name: "notices seen",
    enters: ["notice shown to the responsible", "notice marked as seen", "mark refused to someone else", "mark of a missing entry refused", "position correction has no notice", "mark refused to a disabled user"],
    build: (): History => ({ steps: [s("undoStop", phaseAt("apA2")), s("updatePosition", 0), s("undoStop", phaseAt("apB1")), s("undoDecision", 2), s("markSeen", 2, 1), s("markSeen", 2, 4), s("markSeen", 1, 0), s("markSeen", 2, 0), s("markSeen", 2, 0), s("markSeen", 7, 0)] }),
  },
];

constructed.push({
  name: "exercise evaluation reopened",
  enters: ["exercise evaluation reopened", "reopen evaluation refused: phase decided", "reopen evaluation refused: not an exercise", "unknown id refused"],
  build: (): History => ({ steps: [s("reopenEvaluation", EVALUATION_IDS.indexOf("ev-sD2")), s("reopenEvaluation", EVALUATION_IDS.indexOf("ev-sD2")), s("reopenEvaluation", EVALUATION_IDS.indexOf("ev-sA2")), s("reopenEvaluation", EVALUATION_IDS.indexOf(CV_EVALUATION))] }),
});

constructed.push({
  name: "another responsible's notice",
  enters: ["mark refused to someone else", "notice shown to the responsible"],
  // The entry is Piero's (pos2): Olga, responsible of pos1, may not mark it
  build: (): History => ({ steps: [s("undoDecision", 2), s("markSeen", 0, 0), s("markSeen", 0, 1), s("markSeen", 0, 1)] }),
});

const STATES = [...new Set(constructed.flatMap((c) => c.enters))];
const histories = { arbitrary: historyArbitrary, states: STATES, runs: 60, fixedSeeds: [20261212], constructed };

// ---------------------------------------------------------------- model

/** The phase status by the rule documented on refreshPhaseStatus: it follows the sessions and their feedback */
function statusFromSessions(p: Phase): string {
  if (p.sessions.some((x) => x.status === "scheduled" || x.status === "in_progress")) return "session_planned";
  const completed = p.sessions.filter((x) => x.status === "completed");
  if (completed.length === 0) return "pending";
  const allSent = completed.every((x) => x.panel.every((u) => x.feedback.some((f) => f.interviewer === u && f.status === "submitted")));
  return allSent ? "awaiting_decision" : "session_planned";
}

const clearDecision = (p: Phase) => Object.assign(p, { outcome: null, reasonId: null, note: null, decidedBy: null, decidedAt: null });

type Entry = { index: number; applicationId: string | null; positionId: PositionId; action: string; entity: string; createdAt: number; seenAt: number | null };
type Notice = {
  entryIndex: number;
  action: string;
  entity: string;
  applicationId: string;
  positionId: PositionId;
  positionTitle: string;
  candidateName: string;
  authorName: string;
  reason: string;
  createdAt: number;
};
type StepExpected = { accepted: boolean; error?: string; refs?: Record<string, string>; applications: Application[]; notices: Record<string, Notice[]>; seenAt: Array<number | null> };
type Expected = { steps: StepExpected[]; states: string[] };

function model(plan: Plan): Expected {
  const apps = structuredClone(SEED);
  const entries: Entry[] = [];
  const states = new Set<string>();
  const steps: StepExpected[] = [];
  const findPhase = (id: string) => apps.flatMap((a) => a.phases.map((p) => ({ a, p }))).find(({ p }) => p.id === id);
  const findFeedback = (id: string) =>
    apps.flatMap((a) => a.phases.flatMap((p) => p.sessions.flatMap((x) => x.feedback.map((f) => ({ a, p, f }))))).find(({ f }) => f.id === id);

  /** The stage's date moves only when the stage changes */
  const toPhases = (a: Application, at: number) => {
    if (a.stage !== "in_phases") Object.assign(a, { stage: "in_phases", stageChangedAt: at });
    else states.add("stage already in phases, its date kept");
  };
  const refsOf = (a: Application) => ({ applicationId: a.id, candidateId: `c-${a.id}`, positionId: a.positionId });
  let refs: Record<string, string> | undefined;

  /** Applies one command; returns the refusal, or the entry it recorded */
  function apply(c: Command): string | Omit<Entry, "index" | "createdAt" | "seenAt"> {
    switch (c.kind) {
      case "undoStop": {
        const hit = findPhase(c.id);
        if (!hit) return NOT_FOUND;
        if (hit.p.status !== "stopped") return NOT_STOPPED;
        states.add(hit.p.sessions.some((x) => x.status === "completed") ? "stop undone after a completed interview" : "stop undone after a cancelled session");
        clearDecision(hit.p);
        hit.p.status = statusFromSessions(hit.p);
        toPhases(hit.a, c.time);
        refs = refsOf(hit.a);
        return { applicationId: hit.a.id, positionId: hit.a.positionId, action: "undo-stop", entity: "applicationPhase" };
      }
      case "undoDecision": {
        const a = apps.find((x) => x.id === c.id);
        if (!a) return NOT_FOUND;
        if (a.decision === null) return NO_DECISION;
        Object.assign(a, noDecision);
        toPhases(a, c.time);
        refs = refsOf(a);
        states.add("final decision undone");
        return { applicationId: a.id, positionId: a.positionId, action: "undo-decision", entity: "application" };
      }
      case "reopenFeedback": {
        const hit = findFeedback(c.id);
        if (!hit) return NOT_FOUND;
        if (hit.f.status !== "submitted") return NOT_SENT;
        if (hit.p.status === "advanced" || hit.p.status === "stopped") return PHASE_DECIDED;
        hit.f.status = "draft";
        hit.p.status = statusFromSessions(hit.p);
        states.add("feedback reopened");
        refs = { ...refsOf(hit.a), sessionId: hit.p.sessions.find((x) => x.feedback.includes(hit.f))!.id, applicationPhaseId: hit.p.id, feedbackId: hit.f.id };
        return { applicationId: hit.a.id, positionId: hit.a.positionId, action: "reopen-feedback", entity: "sessionFeedback" };
      }
      case "backToPhase": {
        const hit = findPhase(c.id);
        if (!hit) return NOT_FOUND;
        if (hit.a.decision !== null) return DECISION_STANDS;
        if (hit.p.status !== "advanced") return NOT_ADVANCED;
        if (hit.a.phases.some((p) => p.order > hit.p.order && p.status === "stopped")) states.add("back over a stopped phase");
        states.add("back to an earlier phase");
        hit.a.phases = hit.a.phases.filter((p) => p.order <= hit.p.order);
        clearDecision(hit.p);
        hit.p.status = statusFromSessions(hit.p);
        toPhases(hit.a, c.time);
        refs = refsOf(hit.a);
        return { applicationId: hit.a.id, positionId: hit.a.positionId, action: "back-to-phase", entity: "applicationPhase" };
      }
      case "reopenEvaluation": {
        if (c.id === CV_EVALUATION) return NOT_EXERCISE;
        const hit = apps.flatMap((a) => a.phases.flatMap((p) => p.sessions.map((x) => ({ a, p, x })))).find(({ x }) => x.evaluation && `ev-${x.id}` === c.id);
        if (!hit) return NOT_FOUND;
        if (hit.p.status === "advanced" || hit.p.status === "stopped") return PHASE_DECIDED;
        hit.x.evaluation = false;
        states.add("exercise evaluation reopened");
        refs = { ...refsOf(hit.a), sessionId: hit.x.id, applicationPhaseId: hit.p.id };
        return { applicationId: hit.a.id, positionId: hit.a.positionId, action: "reopen-evaluation", entity: "evaluation" };
      }
      case "updatePosition": {
        if (!(c.id in POSITIONS)) return NOT_FOUND;
        states.add("position correction has no notice");
        return { applicationId: null, positionId: c.id as PositionId, action: "update", entity: "position" };
      }
      case "markSeen":
        throw new Error("markSeen is not a correction");
    }
  }

  const REFUSAL_STATE: Record<string, string> = {
    [NOT_FOUND]: "unknown id refused",
    [NOT_STOPPED]: "undo stop refused: phase not stopped",
    [NO_DECISION]: "undo decision refused: no decision",
    [NOT_SENT]: "reopen refused: not sent",
    [PHASE_DECIDED]: "reopen refused: phase decided",
    [NOT_EXERCISE]: "reopen evaluation refused: not an exercise",
    [DECISION_STANDS]: "back refused: final decision stands",
    [NOT_ADVANCED]: "back refused: phase not advanced",
    [CORRECTION_NOT_FOUND]: "mark of a missing entry refused",
    [NOT_RESPONSIBLE]: "mark refused to someone else",
    [SESSION_EXPIRED]: "mark refused to a disabled user",
  };

  for (const c of plan.commands) {
    let error: string | undefined;
    refs = undefined;
    if (c.kind === "markSeen") {
      const entry = entries[c.entryIndex];
      if (USERS[c.reader].banned) error = SESSION_EXPIRED;
      else if (!entry) error = CORRECTION_NOT_FOUND;
      else if (!entry.applicationId || OWNER_OF[entry.positionId] !== c.reader) error = NOT_RESPONSIBLE;
      else {
        if (entry.seenAt === null) {
          states.add("notice marked as seen");
          entry.seenAt = c.time;
        }
      }
    } else {
      const result = apply(c);
      if (typeof result === "string") error = result;
      else entries.push({ index: entries.length, ...result, createdAt: c.time, seenAt: null });
    }
    if (error) states.add(c.kind === "reopenEvaluation" && error === PHASE_DECIDED ? "reopen evaluation refused: phase decided" : REFUSAL_STATE[error]!);
    const notices = Object.fromEntries(
      READERS.map((u) => [
        u,
        entries
          .filter((e) => e.applicationId !== null && e.seenAt === null && OWNER_OF[e.positionId] === u)
          .reverse()
          .map((e) => {
            const candidate = CANDIDATES[e.applicationId!]!;
            return {
              entryIndex: e.index,
              action: e.action,
              entity: e.entity,
              applicationId: e.applicationId!,
              positionId: e.positionId,
              positionTitle: POSITIONS[e.positionId].title,
              candidateName: `${candidate.firstName} ${candidate.lastName}`,
              authorName: USERS.ada.name,
              reason: BY.reason,
              createdAt: e.createdAt,
            };
          }),
      ]),
    );
    if (Object.values(notices).some((list) => list.length > 0)) states.add("notice shown to the responsible");
    steps.push({ accepted: !error, ...(error ? { error } : {}), ...(refs ? { refs } : {}), applications: structuredClone(apps), notices, seenAt: entries.map((e) => e.seenAt) });
  }
  return { steps, states: [...states] };
}

// ---------------------------------------------------------------- driver

const db = memoryPrisma.client as unknown as Parameters<typeof adminUndoPhaseStop>[0];
const BY = { actor: { userId: "ada", role: "admin" as const }, reason: "Correzione richiesta" };
const time = (value: unknown) => (value instanceof Date ? value.getTime() : null);

/** The applications as the model holds them, read back from the tables */
function readApplications(): Application[] {
  const t = memoryPrisma.snapshot();
  return (t.application ?? []).map((a) => ({
    id: String(a.id),
    positionId: a.positionId as PositionId,
    stage: String(a.stage),
    decision: (a.decision as string | null) ?? null,
    decisionReasonId: (a.decisionReasonId as string | null) ?? null,
    decisionNote: (a.decisionNote as string | null) ?? null,
    decisionSalary: (a.decisionSalary as number | null) ?? null,
    decisionContractType: (a.decisionContractType as string | null) ?? null,
    decisionDailyRate: (a.decisionDailyRate as number | null) ?? null,
    decisionDurationMonths: (a.decisionDurationMonths as number | null) ?? null,
    decidedBy: (a.decidedBy as string | null) ?? null,
    decidedAt: time(a.decidedAt),
    stageChangedAt: time(a.stageChangedAt),
    phases: (t.applicationPhase ?? [])
      .filter((p) => p.applicationId === a.id)
      .map((p) => ({
        id: String(p.id),
        order: Number((t.positionPhase ?? []).find((pp) => pp.id === p.positionPhaseId)?.order),
        status: String(p.status),
        outcome: (p.outcome as string | null) ?? null,
        reasonId: (p.reasonId as string | null) ?? null,
        note: (p.note as string | null) ?? null,
        decidedBy: (p.decidedBy as string | null) ?? null,
        decidedAt: time(p.decidedAt),
        sessions: (t.phaseSession ?? [])
          .filter((x) => x.applicationPhaseId === p.id)
          .map((x) => ({
            id: String(x.id),
            status: String(x.status),
            panel: (t.sessionInterviewer ?? []).filter((i) => i.sessionId === x.id).map((i) => String(i.userId)),
            evaluation: (t.evaluation ?? []).some((e) => e.exerciseAttemptId === `at-${String(x.id)}`),
            feedback: (t.sessionFeedback ?? [])
              .filter((f) => f.sessionId === x.id)
              .map((f) => ({ id: String(f.id), interviewer: String(f.interviewerId), status: f.status === "submitted" && f.submittedAt ? "submitted" : f.status === "draft" && !f.submittedAt ? "draft" : `${String(f.status)} with submittedAt=${String(f.submittedAt)}` }) as Feedback),
          })),
      }))
      .sort((x, y) => x.order - y.order),
  }));
}

/** Corrections recorded so far, in the order they were written */
const orderedEntries = () =>
  [...(memoryPrisma.snapshot().adminCorrection ?? [])].sort(
    (a, b) => Number(String(a.id).split("-").pop()) - Number(String(b.id).split("-").pop()),
  );
const entryId = (n: number) => orderedEntries()[n]?.id as string | undefined;

function run(c: Command): Promise<unknown> {
  switch (c.kind) {
    case "undoStop": return adminUndoPhaseStop(db, BY, c.id);
    case "undoDecision": return adminUndoFinalDecision(db, BY, c.id);
    case "reopenFeedback": return adminReopenFeedback(db, BY, c.id);
    case "backToPhase": return adminBackToPhase(db, BY, c.id);
    case "reopenEvaluation": return adminReopenEvaluation(db, BY, c.id);
    case "updatePosition": {
      const pos = POSITIONS[c.id as PositionId];
      return adminUpdatePosition(db, BY, c.id, {
        title: pos?.title ?? "Pos",
        description: "Nota",
        ownerId: pos?.ownerId ?? "olga",
        status: "open",
        engagementType: "internal",
      });
    }
    case "markSeen": return markCorrectionSeen(db, { userId: c.reader, role: c.reader === "ada" ? "admin" : "user" }, entryId(c.entryIndex) ?? "missing-entry");
  }
}

type StepObserved = { accepted: boolean; error?: string; crash?: boolean; refs?: unknown; applications: Application[]; notices: Record<string, Notice[]>; seenAt: Array<number | null> };

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(T0);
    seed();
    for (const [i, c] of plan.commands.entries()) {
      vi.setSystemTime(c.time);
      let outcome: Pick<StepObserved, "accepted" | "error" | "crash" | "refs">;
      try {
        const result = await (memoryPrisma.client as { $transaction: (work: () => Promise<unknown>) => Promise<unknown> }).$transaction(() => run(c));
        outcome = { accepted: true, ...(GUIDED.has(c.kind) ? { refs: result } : {}) };
      } catch (error) {
        outcome = { accepted: false, error: String((error as Error).message ?? error), crash: !(error instanceof UserError) };
      }
      const entries = orderedEntries();
      const indexById = new Map(entries.map((e, idx) => [String(e.id), idx]));
      const notices: Record<string, Notice[]> = {};
      for (const reader of READERS) {
        try {
          notices[reader] = (await getCorrectionNotices(reader)).map((n) => ({
            entryIndex: indexById.get(n.id) ?? -1,
            action: n.action,
            entity: n.entity,
            applicationId: n.applicationId,
            positionId: n.positionId as PositionId,
            positionTitle: n.positionTitle,
            candidateName: n.candidateName,
            authorName: n.authorName,
            reason: n.reason,
            createdAt: time(n.createdAt) ?? -1,
          }));
        } catch (error) {
          outcome = { ...outcome, crash: true, error: `notices of ${reader}: ${String((error as Error).message ?? error)}` };
        }
      }
      observe(`step ${i}`, { ...outcome, applications: readApplications(), notices, seenAt: entries.map((e) => time(e.seenAt)) });
    }
  } finally {
    vi.useRealTimers();
  }
}

/** The guided corrections, whose result names what they touched */
const GUIDED = new Set<Kind>(["undoStop", "undoDecision", "reopenFeedback", "backToPhase", "reopenEvaluation"]);

// ---------------------------------------------------------------- checks

const stepsOf = (trace: ReadonlyArray<Observation>) =>
  trace.filter((o) => o.checkpoint.startsWith("step ")).map((o) => ({ checkpoint: o.checkpoint, index: Number(o.checkpoint.slice(5)), seen: o.value as StepObserved }));

const LAW_GUIDED = "guided corrections";
function checkGuided(plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  for (const { checkpoint, index, seen } of stepsOf(trace)) {
    const want = expected.steps[index]!;
    if (seen.crash) return violation(checkpoint, `crashed: ${seen.error}`, LAW_GUIDED);
    if (plan.commands[index]!.kind === "markSeen" || plan.commands[index]!.kind === "updatePosition") continue;
    const verdict =
      differs(`${checkpoint} accepted`, LAW_GUIDED, seen.accepted, want.accepted) ??
      differs(`${checkpoint} error`, LAW_GUIDED, seen.error, want.error) ??
      differs(`${checkpoint} applications`, LAW_GUIDED, seen.applications, want.applications) ??
      differs(`${checkpoint} refs`, LAW_GUIDED, seen.refs, want.refs);
    if (verdict) return verdict;
  }
  return pass;
}

const LAW_NOTICES = "notices";
function checkNotices(plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  for (const { checkpoint, index, seen } of stepsOf(trace)) {
    const want = expected.steps[index]!;
    if (seen.crash) return violation(checkpoint, `crashed: ${seen.error}`, LAW_NOTICES);
    const verdict =
      (plan.commands[index]!.kind === "markSeen"
        ? differs(`${checkpoint} accepted`, LAW_NOTICES, seen.accepted, want.accepted) ?? differs(`${checkpoint} error`, LAW_NOTICES, seen.error, want.error)
        : undefined) ??
      differs(`${checkpoint} notices`, LAW_NOTICES, seen.notices, want.notices) ??
      differs(`${checkpoint} seenAt`, LAW_NOTICES, seen.seenAt, want.seenAt);
    if (verdict) return verdict;
  }
  return pass;
}

// ---------------------------------------------------------------- calibrations

const editStep = (trace: ReadonlyArray<Observation>, index: number, edit: (seen: StepObserved) => StepObserved) =>
  trace.map((o) => (o.checkpoint === `step ${index}` ? { ...o, value: edit(structuredClone(o.value) as StepObserved) } : o));
const editPhase = (seen: StepObserved, id: string, change: Partial<Phase>): StepObserved => ({
  ...seen,
  applications: seen.applications.map((a) => ({ ...a, phases: a.phases.map((p) => (p.id === id ? { ...p, ...change } : p)) })),
});

const common = { histories, resolve, model: (plan: Plan) => model(plan), reached: (_plan: Plan, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states, driver };

describe("guided corrections and their notices", () => {
  oracleProperty({
    ...common,
    owns: [
      "lib/services/admin-corrections.ts#adminUndoPhaseStop",
      "lib/services/admin-corrections.ts#adminUndoFinalDecision",
      "lib/services/admin-corrections.ts#adminReopenFeedback",
      "lib/services/admin-corrections.ts#adminBackToPhase",
      "lib/services/admin-corrections.ts#adminReopenEvaluation",
    ],
    id: "guided-corrections/consistent",
    law: {
      statement:
        "For every guided correction by an admin: undoing a stop clears the phase's decision, gives it the status its sessions give and returns the application to 'in fasi'; undoing the final decision clears every decision field and returns the application to 'in fasi'; reopening a sent feedback of an undecided phase makes it a draft and gives the phase the status its sessions give; going back to an advanced phase deletes the later phases with their sessions and feedback, clears that phase's decision as undoing a stop does and returns the application to 'in fasi'; reopening the final evaluation of a session's exercise in an undecided phase deletes it, and is refused for an evaluation that is not of an exercise. The stage's date moves only when the stage changes. An accepted guided correction returns the ids of the application, its candidate and position (and, reopening a feedback or an evaluation, its session and phase; a feedback also its own id). An unknown id, nothing to undo, a decided phase (reopen) or a standing final decision (back) is refused with its message and changes nothing.",
      authority: AUTHORITY,
      limits: "The exercise attempt is not judged, and of an evaluation only whether it exists; the correction's entry is judged by the history oracle.",
    },
    check: checkGuided,
    calibrations: [
      {
        name: "undo stop resets the status to awaiting the decision",
        law: LAW_GUIDED,
        history: { constructed: "stops undone" },
        corrupt: (trace) => editStep(trace, 1, (seen) => editPhase(seen, "apB1", { status: "awaiting_decision" })),
      },
      {
        name: "undo stop keeps the author",
        law: LAW_GUIDED,
        history: { constructed: "stops undone" },
        corrupt: (trace) => editStep(trace, 0, (seen) => editPhase(seen, "apA2", { decidedBy: "olga" })),
      },
    ],
  });

  oracleProperty({
    ...common,
    owns: ["lib/data/history.ts#getCorrectionNotices", "lib/services/history.ts#markCorrectionSeen", "lib/services/history.ts#startCorrection"],
    id: "guided-corrections/notices",
    law: {
      statement:
        "For every correction of an application, its position's responsible sees it among their notices, newest first, until they mark it as seen; nobody else sees it; marking it is refused to anyone but that responsible and for an entry that does not exist.",
      authority: AUTHORITY,
      limits: "The positions keep their responsible during a history (a transfer moves the notices with the position, not judged here).",
    },
    check: checkNotices,
    calibrations: [
      {
        name: "the notice stays after it was seen",
        law: LAW_NOTICES,
        history: { constructed: "notices seen" },
        corrupt: (trace) => editStep(trace, 7, (seen) => ({
          ...seen,
          notices: {
            ...seen.notices,
            olga: [
              ...seen.notices.olga!,
              { entryIndex: 2, action: "undo-stop", entity: "applicationPhase", applicationId: "appB", positionId: "pos1", positionTitle: "Backend", candidateName: "Bruno Neri", authorName: "Ada Rossi", reason: BY.reason, createdAt: T0 + 3 * 3_600_000 },
            ],
          },
        })),
      },
    ],
  });
});

describe("reads of guided-corrections", () => {
  oracleProperty({
    owns: [
      "lib/data/history.ts#getCorrectionNotices",
      "lib/services/admin-corrections.ts#adminBackToPhase",
      "lib/services/admin-corrections.ts#adminReopenEvaluation",
      "lib/services/admin-corrections.ts#adminReopenFeedback",
      "lib/services/admin-corrections.ts#adminUndoFinalDecision",
      "lib/services/admin-corrections.ts#adminUndoPhaseStop",
      "lib/services/history.ts#markCorrectionSeen",
      "lib/services/history.ts#startCorrection",
    ],
    ...projectedReads({
      id: "guided-corrections/projected-reads",
      histories,
      resolve,
      driver,
      wholeRows: { "lib/services/history.ts#rowsOf": "records every column of the rows a correction can change, so undo can restore them" },
    }),
    check: checkProjectedReads,
  });
});
