/**
 * This oracle owns the history of what changed outside the selection flow:
 * one transfer entry for every change of a position's responsible, one
 * correction entry, with the values before and after, for every admin
 * correction, the undo of an entry, and the author of a decision an admin
 * sets. It owns lib/services/history.ts, the admin corrections of
 * lib/services/admin-corrections.ts and `updatePosition`.
 *
 * ```ts
 * updatePosition(olga, "pos1", { ownerId: "piero", … })        // → one transfer: pos1, Olga → Piero, by Olga
 * adminDeleteSession(db, { actor: ada, reason: "Doppia" }, "s12") // → one entry: before = the session, its feedback, questions and attempt; after = none
 * adminDeleteSession(db, { actor: ada, reason: "  " }, "s12")     // → refused: "Indica il motivo della correzione"; nothing written
 * undoCorrection(db, { actor: ada, reason: "Errore" }, entryId)   // → the rows back as they were, as a new entry; refused if they changed since or their container is gone
 * adminUpdateApplicationPhase(db, by, "ap12", { outcome: "advance", … }) // → decided by Ada, now
 * ```
 *
 * Why is an undo refused after an unrelated-looking edit? Because the entry
 * keeps only the values the correction left: when a later edit (any edit,
 * even another correction) changed one of them, putting back the old values
 * would silently erase that edit. The undo writes only when every row the
 * entry lists still holds the values it lists afterwards.
 *
 * Two parts decide every check: the entry (who, why, what, and the rows
 * before and after) and the scope (the whole application for anything inside
 * one, the row itself for a position, a phase of the path or a candidate).
 * The laws, from the decisions by Paolo Bernardini (GitHub violabg),
 * 2026-12-12 (next-steps/PERMISSIONS_DECISIONS.md, decisions 7 and 17, laws
 * S1, S2, S3, S6). Transfers: every accepted change of a position's
 * responsible, by the responsible or an admin, from the dashboard, the admin
 * area or an undo, records exactly one transfer (position, from, to, author,
 * names); a save that keeps the responsible, or a refused one, records none.
 * Corrections: every admin correction, raw or guided, needs an admin and a
 * reason; refused, it writes nothing; accepted, it records exactly one entry
 * with author, reason, action and target, whose rows before and after are
 * the true values, and list every value the correction changed. Undo: an
 * undo puts back the values before of every row its entry lists and is
 * itself an entry; it is refused when the entry was undone already, when it
 * deleted a row outside an application, when the rows changed since, when
 * what contained a row to put back is gone (decision by Paolo Bernardini
 * (GitHub violabg), 2026-12-24), or when it would leave two active sessions
 * in a phase (as any correction of a session: decision by Paolo Bernardini
 * (GitHub violabg), 2026-12-23). What contains a row is what takes it along
 * when it is deleted: the exercise contains its attempts, as the session does.
 * Decider: when an admin sets or changes a phase outcome or a final
 * decision, the admin is its author and the moment of the correction its
 * date; when the admin clears it, both go.
 *
 * How the oracle knows. The driver runs the real services on the in-memory
 * database (tests/mocks/memory-prisma.ts) and records every table after each
 * step. The model predicts, from the plan, who acts, with which reason, on
 * which target; the check compares each step's tables with the ones before
 * it: whether the step had to be accepted, which entry and transfer it had to
 * add, and whether the entry's values are those of the tables. The phase
 * status a correction recomputes belongs to the guided-corrections and
 * whole-turn oracles.
 *
 * Limits: a deletion outside an application (position, phase of the path,
 * candidate, exercise, question) removes dependent rows the entry does not
 * list, so its entry lists the deleted row only and its undo is refused; the
 * stamp `updatedAt` is not a value of a correction. Users and reasons are
 * never deleted here: an undo that names a deleted one is not covered.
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

import {
  adminBackToPhase,
  adminReopenEvaluation,
  adminDeleteApplication,
  adminDeleteApplicationPhase,
  adminDeleteCandidate,
  adminDeleteExercise,
  adminDeleteFeedback,
  adminDeletePosition,
  adminDeletePositionPhase,
  adminDeleteQuestion,
  adminDeleteSession,
  adminReopenFeedback,
  adminUndoFinalDecision,
  adminUndoPhaseStop,
  adminUpdateApplication,
  adminUpdateApplicationPhase,
  adminUpdateCandidate,
  adminUpdateDecision,
  adminUpdateExercise,
  adminUpdateFeedback,
  adminUpdatePosition,
  adminUpdatePositionPhase,
  adminUpdateSession,
} from "@/lib/services/admin-corrections";
import { undoCorrection } from "@/lib/services/history";
import { updatePosition } from "@/lib/services/positions";
import { UserError } from "@/lib/services/user-error";

const AUTHORITY =
  "Decisions by Paolo Bernardini (GitHub violabg), 2026-12-12, next-steps/PERMISSIONS_DECISIONS.md: 7 (a transfer of a position is recorded in a history) and 17 (admin corrections need a reason, are recorded with author, date, before and after, can be undone from the history; an admin-set decision records author and date); laws S1, S2, S3 and S6 approved the same day. Decision by Paolo Bernardini (GitHub violabg), 2026-12-23: a correction never leaves two active sessions in a phase. Decision by Paolo Bernardini (GitHub violabg), 2026-12-24: an undo is refused, as when the data changed, when what contained a row to put back no longer exists";

// ---------------------------------------------------------------- the people and the seed

const USERS = {
  ada: { name: "Ada Rossi", actor: "admin" },
  bruno: { name: "Bruno Verdi", actor: "admin" },
  olga: { name: "Olga Neri", actor: "owner" },
  piero: { name: "Piero Bianchi", actor: "owner" },
  ivo: { name: "Ivo Gialli", actor: "interviewer" },
} as const;
type UserId = keyof typeof USERS;
const isAdmin = (id: UserId) => USERS[id].actor === "admin";
const canOwn = (id: UserId) => USERS[id].actor !== "interviewer";

/** Who acts: admins most of the time, so corrections are mostly accepted */
const ACTORS: UserId[] = ["ada", "ada", "bruno", "olga", "ivo"];
/** Reasons: two real ones (one with spaces around), and two blank ones */
const REASONS = ["Dato inserito per errore", "Dato inserito per errore", "  Richiesta del responsabile  ", "", "   "];

const ADMIN_MESSAGE = "Operazione riservata agli amministratori";
const REASON_MESSAGE = "Indica il motivo della correzione";
const NOT_FOUND = "Elemento non trovato";
const INVALID_OWNER = "Il responsabile della posizione deve essere un Responsabile o un Amministratore";
const DUPLICATE_EMAIL = "Email già usata da un altro candidato";
const CORRECTION_NOT_FOUND = "Correzione non trovata";
const ALREADY_UNDONE = "Correzione già annullata";
const CHANGED_SINCE = "I dati sono cambiati dopo la correzione: non si può annullare";
const ALREADY_ACTIVE = "La fase ha già una sessione attiva";
const ACTIVE: readonly unknown[] = ["scheduled", "in_progress"];
const NOT_UNDOABLE = "Questa eliminazione non si può annullare dallo storico";

const T0 = Date.UTC(2026, 11, 1, 9);
const at = (minutes: number) => new Date(T0 + minutes * 60_000);
const stepTime = (index: number) => T0 + (index + 1) * 3_600_000;

const user = (id: UserId) => ({ id, name: USERS[id].name, actor: USERS[id].actor, emailVerified: true, banned: false });

function seed() {
  memoryPrisma.load({
    user: (Object.keys(USERS) as UserId[]).map(user),
    reason: ["r1", "r2"].map((id) => ({ id, label: id, isActive: true })),
    position: [
      { id: "pos1", ownerId: "olga" },
      { id: "pos2", ownerId: "piero" },
    ].map((row) => ({ ...row, title: `Posizione ${row.id}`, description: null, status: "open", engagementType: "internal", experienceLevel: "", skills: [], softSkills: [], contractType: null, pathTemplateId: null, createdBy: row.ownerId, createdAt: at(0) })),
    positionPhase: [
      { id: "p11", positionId: "pos1", order: 1 },
      { id: "p12", positionId: "pos1", order: 2 },
      { id: "p21", positionId: "pos2", order: 1 },
    ].map((row) => ({ ...row, name: `Fase ${row.order}`, type: "technical" })),
    candidate: ["c1", "c2", "c3"].map((id) => ({ id, firstName: `Nome ${id}`, lastName: "Neri", email: `${id}@example.com`, doNotContact: false, doNotContactNote: null, resumeUrl: id === "c2" ? "c2/cv.pdf" : null, dateOfBirth: null, createdAt: at(0) })),
    exercise: [
      { id: "ex1", positionId: "pos1", positionPhaseId: "p12", title: "Esercizio", timeLimit: 30, createdAt: at(0) },
      { id: "ex2", positionId: null, positionPhaseId: null, title: "Libreria", timeLimit: null, createdAt: at(0) },
    ],
    question: [
      { id: "q1", type: "open", question: "Spiega REST", archiveUrl: null, createdAt: at(0) },
      { id: "q2", type: "codebase", question: "Rivedi il repo", archiveUrl: "archives/q2.zip", createdAt: at(0) },
    ],
    exerciseQuestion: [{ id: "eq1", exerciseId: "ex1", questionId: "q1", order: 0 }],
    application: [
      { id: "app1", candidateId: "c1", positionId: "pos1", stage: "in_phases", practicalInfo: { noticePeriod: "1 mese", location: "Milano" }, decision: null, decidedBy: null, decidedAt: null, decisionSalary: null },
      { id: "app2", candidateId: "c2", positionId: "pos1", stage: "rejected", practicalInfo: null, decision: null, decidedBy: null, decidedAt: null, decisionSalary: null },
      { id: "app3", candidateId: "c3", positionId: "pos2", stage: "hired", practicalInfo: null, decision: "hired", decidedBy: "piero", decidedAt: at(50), decisionSalary: 40_000 },
    ].map((row) => ({ ...row, stageChangedAt: at(1), triageReasonId: null, triageNote: null, triagedAt: at(1), triagedBy: "olga", decisionReasonId: null, decisionNote: null, decisionContractType: null, decisionDailyRate: null, decisionDurationMonths: null, createdAt: at(0) })),
    applicationPhase: [
      { id: "ap11", applicationId: "app1", positionPhaseId: "p11", status: "advanced", outcome: "advance", reasonId: null, note: null, decidedBy: "olga", decidedAt: at(10) },
      { id: "ap12", applicationId: "app1", positionPhaseId: "p12", status: "awaiting_decision", outcome: null, reasonId: null, note: null, decidedBy: null, decidedAt: null },
      { id: "ap21", applicationId: "app2", positionPhaseId: "p11", status: "stopped", outcome: "stop", reasonId: "r1", note: "Non adatto", decidedBy: "olga", decidedAt: at(20) },
      { id: "ap31", applicationId: "app3", positionPhaseId: "p21", status: "advanced", outcome: "advance", reasonId: null, note: null, decidedBy: "piero", decidedAt: at(30) },
    ].map((row) => ({ ...row, enteredAt: at(2) })),
    phaseSession: [
      { id: "s11", applicationPhaseId: "ap11", status: "completed" },
      { id: "s12", applicationPhaseId: "ap12", status: "completed" },
      { id: "s21", applicationPhaseId: "ap21", status: "cancelled" },
      { id: "s31", applicationPhaseId: "ap31", status: "completed" },
      { id: "s12c", applicationPhaseId: "ap12", status: "cancelled" },
    ].map((row, i) => ({ ...row, scheduledAt: at(100 + i), durationMinutes: 60, meetingUrl: null, startedAt: null, endedAt: null, sequence: 0, createdBy: "olga", createdAt: at(3), updatedAt: at(3) })),
    sessionInterviewer: [
      ["s11", "ivo"],
      ["s12", "ivo"],
      ["s12", "olga"],
      ["s21", "ivo"],
      ["s31", "ivo"],
    ].map(([sessionId, userId]) => ({ id: `${sessionId}-${userId}`, sessionId, userId })),
    sessionPreparationItem: [{ id: "q12", sessionId: "s12", text: "Domanda sul CV", order: 0, origin: "cv", sourceRef: null }],
    sessionFeedback: [
      { id: "f11", sessionId: "s11", interviewerId: "ivo" },
      { id: "f12a", sessionId: "s12", interviewerId: "ivo" },
      { id: "f12b", sessionId: "s12", interviewerId: "olga" },
      { id: "f31", sessionId: "s31", interviewerId: "ivo" },
    ].map((row) => ({ ...row, status: "submitted", notes: `Note ${row.id}`, exerciseOutcome: null, practicalInfo: null, submittedAt: at(200), createdAt: at(150), updatedAt: at(200) })),
    sessionFeedbackItem: [{ id: "fi12", feedbackId: "f12a", source: "session", sourceItemId: "q12", kind: "question", text: "Domanda sul CV", order: 0, checked: true, note: null }],
    exerciseAttempt: [{ id: "ea12", phaseSessionId: "s12", candidateId: "c1", exerciseId: "ex1", status: "in_progress", startedAt: at(120), codebaseStartedAt: null, completedAt: null, answers: null, token: "tok-ea12", createdAt: at(110) }],
    evaluation: [{ id: "ev12", title: "Esercizio", exerciseAttemptId: "ea12", candidateId: null, positionId: null, evaluation: "Buono", strengths: ["chiaro"], weaknesses: [], recommendation: null, fitScore: null, exerciseScore: 80, answerEvaluations: null, notes: null, aiModel: null, promptVersion: null, promptHash: null, createdBy: "olga", createdAt: at(145), updatedAt: at(145) }],
    adminCorrection: [],
    positionTransfer: [],
  });
}

/** The selection tables a correction can change, and the two history tables */
const DOMAIN = ["position", "positionPhase", "candidate", "exercise", "question", "exerciseQuestion", "application", "applicationPhase", "phaseSession", "sessionInterviewer", "sessionPreparationItem", "sessionFeedback", "sessionFeedbackItem", "exerciseAttempt", "evaluation"] as const;
const HISTORY = ["adminCorrection", "positionTransfer"] as const;

const TARGETS = {
  position: ["pos1", "pos2"],
  candidate: ["c1", "c2", "c3"],
  positionPhase: ["p11", "p12", "p21"],
  exercise: ["ex1", "ex2"],
  question: ["q1", "q2"],
  application: ["app1", "app2", "app3"],
  applicationPhase: ["ap11", "ap12", "ap21", "ap31"],
  phaseSession: ["s11", "s12", "s21", "s31", "s12c"],
  sessionFeedback: ["f11", "f12a", "f12b", "f31"],
  evaluation: ["ev12"],
} as const;
type TargetTable = keyof typeof TARGETS;

// ---------------------------------------------------------------- histories

/** What each step does, the table of its target and the action its entry names */
const KINDS = {
  flowUpdatePosition: { table: "position", action: null },
  updatePosition: { table: "position", action: "update" },
  deletePosition: { table: "position", action: "delete" },
  updatePositionPhase: { table: "positionPhase", action: "update" },
  deletePositionPhase: { table: "positionPhase", action: "delete" },
  updateCandidate: { table: "candidate", action: "update" },
  deleteCandidate: { table: "candidate", action: "delete" },
  updateExercise: { table: "exercise", action: "update" },
  deleteExercise: { table: "exercise", action: "delete" },
  deleteQuestion: { table: "question", action: "delete" },
  updateApplication: { table: "application", action: "update" },
  deleteApplication: { table: "application", action: "delete" },
  updateDecision: { table: "application", action: "decision" },
  updatePhase: { table: "applicationPhase", action: "update" },
  deletePhase: { table: "applicationPhase", action: "delete" },
  updateSession: { table: "phaseSession", action: "update" },
  deleteSession: { table: "phaseSession", action: "delete" },
  updateFeedback: { table: "sessionFeedback", action: "update" },
  deleteFeedback: { table: "sessionFeedback", action: "delete" },
  undoStop: { table: "applicationPhase", action: "undo-stop" },
  undoDecision: { table: "application", action: "undo-decision" },
  reopenFeedback: { table: "sessionFeedback", action: "reopen-feedback" },
  backToPhase: { table: "applicationPhase", action: "back-to-phase" },
  reopenEvaluation: { table: "evaluation", action: "reopen-evaluation" },
  undo: { table: null, action: "undo" },
} as const satisfies Record<string, { table: TargetTable | null; action: string | null }>;
type Kind = keyof typeof KINDS;
const KIND_NAMES = Object.keys(KINDS) as Kind[];
/** Undo is drawn more often than any one correction, so entries get undone */
const KIND_COUNT = KIND_NAMES.length + 3;
const kindOf = (n: number): Kind => KIND_NAMES[Math.min(n, KIND_NAMES.length - 1)]!;

type Step = { kind: number; actor: number; reason: number; target: number; variant: number };
type History = { steps: Step[] };

const stepArbitrary = fc.record({
  kind: fc.integer({ min: 0, max: KIND_COUNT - 1 }),
  actor: fc.integer({ min: 0, max: ACTORS.length - 1 }),
  reason: fc.integer({ min: 0, max: REASONS.length - 1 }),
  target: fc.integer({ min: 0, max: 5 }),
  variant: fc.integer({ min: 0, max: 3 }),
});
const historyArbitrary = fc.record({ steps: fc.array(stepArbitrary, { minLength: 1, maxLength: 9 }) });

/** One step as the services see it; `target` of an undo is the n-th entry, read when the step runs */
type Command = { kind: Kind; actor: UserId; reason: string; target: string; entryIndex: number; variant: number; time: number };
type Plan = { history: History; commands: Command[] };

function resolve(history: History): Plan {
  return {
    history,
    commands: history.steps.map((step, index) => {
      const kind = kindOf(step.kind);
      const table = KINDS[kind].table;
      const ids: readonly string[] = table ? TARGETS[table] : [];
      return {
        kind,
        actor: ACTORS[step.actor]!,
        reason: REASONS[step.reason]!,
        target: ids[step.target % (ids.length + 1)] ?? `missing-${table ?? "entry"}`,
        entryIndex: step.target,
        variant: step.variant,
        time: stepTime(index),
      };
    }),
  };
}

const OWNERS: UserId[] = ["olga", "piero", "ada", "ivo"];
const PHASE_EDITS = [
  { status: "awaiting_decision", outcome: null, reasonId: null, note: null },
  { status: "advanced", outcome: "advance", reasonId: null, note: null },
  { status: "stopped", outcome: "stop", reasonId: "r2", note: "Corretto" },
  { status: "stopped", outcome: "stop", reasonId: "r1", note: "Non adatto" },
] as const;
const DECISION_EDITS = [
  { decision: null, decisionReasonId: null, decisionNote: null, decisionSalary: null, decisionContractType: null, decisionDailyRate: null, decisionDurationMonths: null },
  { decision: "hired", decisionReasonId: null, decisionNote: null, decisionSalary: 40_000, decisionContractType: null, decisionDailyRate: null, decisionDurationMonths: null },
  { decision: "rejected", decisionReasonId: "r2", decisionNote: "Profilo diverso", decisionSalary: null, decisionContractType: null, decisionDailyRate: null, decisionDurationMonths: null },
  { decision: "hired", decisionReasonId: null, decisionNote: null, decisionSalary: 45_000, decisionContractType: "CCNL", decisionDailyRate: null, decisionDurationMonths: null },
] as const;
const STAGES = ["triage", "in_phases", "rejected", "hired"] as const;
const SESSION_STATUSES = ["scheduled", "completed", "cancelled", "in_progress"] as const;

const s = (kind: Kind, target: number, rest: Partial<Step> = {}): Step => ({ kind: KIND_NAMES.indexOf(kind), actor: 0, reason: 0, target, variant: 0, ...rest });

const constructed = [
  {
    name: "transfers by the responsible and by an admin",
    enters: ["owner transferred by the responsible", "owner transferred by an admin", "save keeping the owner", "transfer refused"],
    build: (): History => ({ steps: [s("flowUpdatePosition", 0, { actor: 3, variant: 1 }), s("flowUpdatePosition", 0, { actor: 3, variant: 0 }), s("updatePosition", 1, { variant: 2 }), s("updatePosition", 1, { variant: 2 }), s("flowUpdatePosition", 1, { actor: 4, variant: 1 }), s("updatePosition", 0, { variant: 3 })] }),
  },
  {
    name: "refused corrections",
    enters: ["correction refused without a reason", "correction refused to a non-admin", "correction of a missing row refused"],
    build: (): History => ({ steps: [s("updateSession", 1, { reason: 3 }), s("deleteSession", 1, { actor: 3 }), s("updateFeedback", 4, { reason: 4, actor: 4 }), s("deleteApplication", 3), s("updatePhase", 4)] }),
  },
  {
    name: "a deletion undone",
    enters: ["deletion recorded with the rows it removed", "correction undone", "deleted rows restored by an undo", "undo refused: already undone", "undo of an undo"],
    build: (): History => ({ steps: [s("deleteSession", 1), s("undo", 0), s("undo", 0), s("undo", 1)] }),
  },
  {
    name: "an undo after a later edit",
    enters: ["application correction recorded", "undo refused: changed since", "undo refused: missing entry"],
    build: (): History => ({ steps: [s("updateSession", 1, { variant: 1 }), s("updateSession", 1, { variant: 2 }), s("undo", 0), s("undo", 5)] }),
  },
  {
    // A decided phase keeps its status whatever its sessions do, so nothing the entry lists has changed:
    // s12c is put back once s12 is gone, and bringing s12 back too would leave two active sessions
    name: "an undo that would leave two active sessions",
    enters: ["second active session refused", "undo refused: another session is active", "correction undone"],
    build: (): History => ({ steps: [s("updatePhase", 1, { variant: 1 }), s("updateSession", 1, { variant: 0 }), s("updateSession", 4, { variant: 3 }), s("deleteSession", 1), s("updateSession", 4, { variant: 3 }), s("undo", 2), s("updateSession", 4, { variant: 2 }), s("undo", 2)] }),
  },
  {
    name: "an undo of a cancellation while another session is planned",
    enters: ["undo refused: another session is active"],
    build: (): History => ({ steps: [s("updatePhase", 1, { variant: 1 }), s("updateSession", 1, { variant: 0 }), s("updateSession", 1, { variant: 2 }), s("updateSession", 4, { variant: 0 }), s("undo", 2)] }),
  },
  {
    // What comes back is a completed session: it does not compete with the planned one
    name: "an undo that puts back a completed session beside a planned one",
    enters: ["correction undone"],
    build: (): History => ({ steps: [s("updatePhase", 1, { variant: 1 }), s("updateSession", 1, { variant: 2 }), s("updateSession", 4, { variant: 0 }), s("undo", 1)] }),
  },
  {
    // One active session per phase: the one planned in another phase does not count
    name: "an undo that puts back a planned session while another phase has one",
    enters: ["correction undone"],
    build: (): History => ({ steps: [s("updatePhase", 1, { variant: 1 }), s("updateSession", 1, { variant: 0 }), s("updateSession", 1, { variant: 2 }), s("updateSession", 0, { variant: 0 }), s("undo", 2)] }),
  },
  {
    name: "an exercise evaluation reopened and undone",
    enters: ["exercise evaluation reopened", "deleted rows restored by an undo"],
    build: (): History => ({ steps: [s("reopenEvaluation", 0), s("undo", 0)] }),
  },
  {
    name: "a reopened evaluation whose phase left the path",
    enters: ["undo refused: container gone"],
    build: (): History => ({ steps: [s("reopenEvaluation", 0), s("deletePositionPhase", 1), s("undo", 0)] }),
  },
  {
    name: "a deleted session whose exercise is gone",
    enters: ["undo refused: container gone"],
    build: (): History => ({ steps: [s("deleteSession", 1), s("deleteExercise", 0), s("undo", 0)] }),
  },
  {
    // A decided phase keeps its status, so the entry of the session does not list the phase
    name: "a deleted session whose phase is gone",
    enters: ["undo refused: container gone"],
    build: (): History => ({ steps: [s("updatePhase", 1, { variant: 1 }), s("deleteSession", 1), s("deletePhase", 1), s("undo", 1)] }),
  },
  {
    name: "deleted feedback whose session is gone",
    enters: ["undo refused: container gone"],
    build: (): History => ({ steps: [s("deleteFeedback", 1), s("deleteSession", 1), s("undo", 0)] }),
  },
  {
    name: "a deleted phase whose application is gone",
    enters: ["undo refused: container gone"],
    build: (): History => ({ steps: [s("deletePhase", 1), s("deleteApplication", 0), s("undo", 0)] }),
  },
  {
    name: "a deleted phase no longer in the path",
    enters: ["undo refused: container gone"],
    build: (): History => ({ steps: [s("deletePhase", 1), s("deletePositionPhase", 1), s("undo", 0)] }),
  },
  {
    // Two phases would come back: the first has lost its place in the path, the second has not
    name: "a deleted application with one of its phases no longer in the path",
    enters: ["undo refused: container gone"],
    build: (): History => ({ steps: [s("deleteApplication", 0), s("deletePositionPhase", 0), s("undo", 0)] }),
  },
  {
    name: "a deleted application whose candidate is gone",
    enters: ["undo refused: container gone"],
    build: (): History => ({ steps: [s("deleteApplication", 0), s("deleteCandidate", 0), s("undo", 0)] }),
  },
  {
    name: "a deleted application whose position is gone",
    enters: ["undo refused: container gone"],
    build: (): History => ({ steps: [s("deleteApplication", 0), s("deletePosition", 0), s("undo", 0)] }),
  },
  {
    name: "an undo after a save of the same values",
    enters: ["undo accepted after a save of the same values"],
    build: (): History => ({ steps: [s("updateSession", 1, { variant: 1 }), s("updateSession", 1, { variant: 1 }), s("undo", 0)] }),
  },
  {
    name: "admin decisions",
    enters: ["phase outcome set by an admin", "phase outcome cleared by an admin", "final decision changed by an admin", "decision fields unchanged"],
    build: (): History => ({ steps: [s("updatePhase", 1, { variant: 1 }), s("updatePhase", 2, { variant: 0 }), s("updateDecision", 2, { variant: 3, reason: 2 }), s("updatePhase", 3, { variant: 1 }), s("updateApplication", 0, { variant: 1 })] }),
  },
  {
    name: "rows outside an application",
    enters: ["undo refused: deletion not undoable", "undo of a transfer", "undo of a position edit without transfer", "Json column restored to null"],
    build: (): History => ({
      steps: [
        s("deletePositionPhase", 1),
        s("undo", 0),
        s("updatePosition", 0, { variant: 0 }),
        s("undo", 1),
        s("updatePosition", 0, { variant: 1 }),
        s("undo", 3),
        s("updateApplication", 1, { variant: 1 }),
        s("undo", 5),
      ],
    }),
  },
  {
    name: "other entity corrections",
    enters: ["row-scope correction recorded", "candidate duplicate email refused"],
    build: (): History => ({
      steps: [
        s("updatePositionPhase", 0, { variant: 1 }),
        s("updateCandidate", 0, { variant: 3 }),
        s("updateExercise", 0, { variant: 1 }),
        s("deleteExercise", 1),
        s("deleteQuestion", 0),
        s("deleteCandidate", 2),
        s("deletePosition", 1),
      ],
    }),
  },
  {
    name: "guided corrections recorded",
    enters: ["guided correction recorded"],
    build: (): History => ({ steps: [s("undoStop", 2), s("undoDecision", 2), s("reopenFeedback", 1), s("backToPhase", 0)] }),
  },
];

const STATES = [...new Set(constructed.flatMap((c) => c.enters))];
const histories = { arbitrary: historyArbitrary, states: STATES, runs: 40, fixedSeeds: [20261212], constructed };

// ---------------------------------------------------------------- model

/** What the plan alone decides about each step: who, why, on what */
type StepFacts = { kind: Kind; actor: UserId; admin: boolean; reason: string; blank: boolean; target: string; entryIndex: number; variant: number; time: number; newOwner: UserId | null; correction: boolean };
type Expected = { steps: StepFacts[] };

function model(plan: Plan): Expected {
  return {
    steps: plan.commands.map((c) => ({
      kind: c.kind,
      actor: c.actor,
      admin: isAdmin(c.actor),
      reason: c.reason.trim(),
      blank: c.reason.trim() === "",
      target: c.target,
      entryIndex: c.entryIndex,
      variant: c.variant,
      time: c.time,
      newOwner: c.kind === "flowUpdatePosition" || c.kind === "updatePosition" ? OWNERS[c.variant]! : null,
      correction: c.kind !== "flowUpdatePosition",
    })),
  };
}

// ---------------------------------------------------------------- driver

type Cell = unknown;
type TableRows = Record<string, Record<string, Cell>>;
type Db = Record<string, TableRows>;

/** Dates become their time value; everything else is already plain data */
const plain = (value: unknown): unknown => {
  if (value instanceof Date) return value.getTime();
  if (Array.isArray(value)) return value.map(plain);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plain(v)]));
  return value;
};

function readDb(): Db {
  const tables = memoryPrisma.snapshot();
  return Object.fromEntries(
    [...DOMAIN, ...HISTORY].map((name) => [name, Object.fromEntries((tables[name] ?? []).map((row) => [String(row.id), plain(row) as Record<string, Cell>]))]),
  );
}

const db = memoryPrisma.client as unknown as Parameters<typeof adminDeleteSession>[0];
const actorOf = (id: UserId) => ({ userId: id, role: isAdmin(id) ? ("admin" as const) : ("user" as const) });

/** The entries in the order they were written */
const entriesOf = (state: Db) => Object.values(state.adminCorrection ?? {}).sort((a, b) => Number(String(a.id).split("-").pop()) - Number(String(b.id).split("-").pop()));

const candidateEmailFor = (target: string, variant: number) =>
  variant === 3 ? (target === "c1" ? "c2@example.com" : "c1@example.com") : `${target}@example.com`;
const POSITION_SKILLS = [["TypeScript"], ["TypeScript", "React"], ["Go"], []] as const;
const POSITION_SOFT_SKILLS = [["Comunicazione"], ["Leadership", "Teamwork"], [], ["Autonomia"]] as const;

function run(c: Command): Promise<unknown> {
  const by = { actor: actorOf(c.actor), reason: c.reason };
  const v = c.variant;
  switch (c.kind) {
    case "flowUpdatePosition":
      return updatePosition(actorOf(c.actor), c.target, { title: `Titolo ${v}`, ownerId: OWNERS[v]! });
    case "updatePosition":
      return adminUpdatePosition(db, by, c.target, {
        title: `Titolo ${v}`,
        description: v % 2 === 1 ? `Descrizione ${v}` : "   ",
        status: v % 2 === 1 ? "closed" : "open",
        ownerId: OWNERS[v]!,
        engagementType: "internal",
        experienceLevel: v % 2 === 1 ? "senior" : "mid",
        skills: [...POSITION_SKILLS[v]!],
        softSkills: [...POSITION_SOFT_SKILLS[v]!],
        contractType: v % 2 === 1 ? "CCNL" : " ",
      });
    case "deletePosition":
      return adminDeletePosition(db, by, c.target);
    case "updatePositionPhase":
      return adminUpdatePositionPhase(db, by, c.target, { name: `Fase ${v}`, type: v % 2 === 1 ? "screening" : "technical" });
    case "deletePositionPhase":
      return adminDeletePositionPhase(db, by, c.target);
    case "updateCandidate":
      return adminUpdateCandidate(db, by, c.target, {
        firstName: `Nome ${v}`,
        lastName: `Cognome ${v}`,
        email: candidateEmailFor(c.target, v),
        doNotContact: v % 2 === 1,
        doNotContactNote: v % 2 === 1 ? "Ha chiesto di non essere contattato" : null,
      });
    case "deleteCandidate":
      return adminDeleteCandidate(db, by, c.target);
    case "updateExercise":
      return adminUpdateExercise(db, by, c.target, { title: `Esercizio ${v}`, timeLimit: v % 2 === 1 ? 45 : null });
    case "deleteExercise":
      return adminDeleteExercise(db, by, c.target);
    case "deleteQuestion":
      return adminDeleteQuestion(db, by, c.target);
    case "updateApplication":
      return adminUpdateApplication(db, by, c.target, {
        stage: STAGES[v]!,
        triageReasonId: null,
        triageNote: `Nota ${v}`,
        practicalInfo: v === 1 ? { location: "Milano", noticePeriod: "1 mese" } : v === 3 ? { location: "Roma" } : null,
      });
    case "deleteApplication":
      return adminDeleteApplication(db, by, c.target);
    case "updateDecision":
      return adminUpdateDecision(db, by, c.target, { ...DECISION_EDITS[v]! });
    case "updatePhase":
      return adminUpdateApplicationPhase(db, by, c.target, { ...PHASE_EDITS[v]! });
    case "deletePhase":
      return adminDeleteApplicationPhase(db, by, c.target);
    case "updateSession":
      return adminUpdateSession(db, by, c.target, { scheduledAt: new Date(T0 + v * 86_400_000).toISOString().replace("Z", "+00:00"), durationMinutes: 30 + 15 * v, meetingUrl: null, status: SESSION_STATUSES[v]! });
    case "deleteSession":
      return adminDeleteSession(db, by, c.target);
    case "updateFeedback":
      return adminUpdateFeedback(db, by, c.target, { opinion: v % 2 === 0 ? "unsure" : null, notes: `Nota ${v}`, exerciseOutcome: null, reopen: v % 2 === 0 });
    case "deleteFeedback":
      return adminDeleteFeedback(db, by, c.target);
    case "undoStop":
      return adminUndoPhaseStop(db, by, c.target);
    case "undoDecision":
      return adminUndoFinalDecision(db, by, c.target);
    case "reopenFeedback":
      return adminReopenFeedback(db, by, c.target);
    case "backToPhase":
      return adminBackToPhase(db, by, c.target);
    case "reopenEvaluation":
      return adminReopenEvaluation(db, by, c.target);
    case "undo": {
      const entry = entriesOf(readDb())[c.entryIndex];
      return undoCorrection(db, by, entry ? String(entry.id) : "missing-entry");
    }
  }
}

type StepObserved = { accepted: boolean; error?: string; crash?: boolean; returned?: unknown; db: Db };

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(T0);
    seed();
    observe("seed", { db: readDb() });
    for (const [i, c] of plan.commands.entries()) {
      vi.setSystemTime(c.time);
      let outcome: Omit<StepObserved, "db">;
      try {
        const returned = await memoryPrismaTransaction(() => run(c));
        outcome = c.kind === "undo" ? { accepted: true, returned } : { accepted: true };
      } catch (error) {
        outcome = { accepted: false, error: String((error as Error).message ?? error), crash: !(error instanceof UserError) };
      }
      observe(`step ${i}`, { ...outcome, db: readDb() });
    }
  } finally {
    vi.useRealTimers();
  }
}

/** The admin actions run each correction in one transaction: a refusal rolls back every write */
const memoryPrismaTransaction = (work: () => Promise<unknown>) =>
  (memoryPrisma.client as { $transaction: (callback: () => Promise<unknown>) => Promise<unknown> }).$transaction(work);

// ---------------------------------------------------------------- relations between the tables

const sameCell = (a: Cell, b: Cell): boolean => JSON.stringify(sorted(a ?? null)) === JSON.stringify(sorted(b ?? null));
const sorted = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sorted);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((k) => [k, sorted((value as Record<string, unknown>)[k])]));
  return value;
};
/** An entry's value as the tables hold it: a stored date is compared by its time */
const entryCell = (value: Cell): Cell => {
  if (value && typeof value === "object" && !Array.isArray(value) && typeof (value as { $date?: unknown }).$date === "string" && Object.keys(value).length === 1) {
    return Date.parse((value as { $date: string }).$date);
  }
  return value;
};
const AUTOMATIC = new Set(["updatedAt"]);
const changedColumns = (a: Record<string, Cell>, b: Record<string, Cell>) =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !AUTOMATIC.has(k) && !sameCell(a[k], b[k]));

type Side = Partial<Record<string, Record<string, Record<string, Cell> | null>>>;
type Entry = Record<string, Cell> & { before: Side; after: Side };

const newRows = (before: Db, after: Db, table: string) => Object.values(after[table] ?? {}).filter((row) => !before[table]?.[String(row.id)]);

/** The application a row belongs to, read in the tables before the step */
function applicationOf(state: Db, table: string, id: string): string | null {
  const row = state[table]?.[id];
  if (!row) return null;
  switch (table) {
    case "application": return id;
    case "applicationPhase": return String(row.applicationId);
    case "phaseSession": return applicationOf(state, "applicationPhase", String(row.applicationPhaseId));
    case "sessionFeedback": return applicationOf(state, "phaseSession", String(row.sessionId));
    case "exerciseAttempt": return applicationOf(state, "phaseSession", String(row.phaseSessionId));
    case "evaluation": return row.exerciseAttemptId ? applicationOf(state, "exerciseAttempt", String(row.exerciseAttemptId)) : null;
    default: return null;
  }
}

/** The target an entry must name, read in the tables before the step */
function expectedTarget(f: StepFacts, before: Db, undone: Entry | undefined) {
  if (f.kind === "undo") {
    return { action: "undo", entity: undone!.entity, entityId: undone!.entityId, positionId: undone!.positionId, applicationId: undone!.applicationId };
  }
  const table = KINDS[f.kind].table!;
  const applicationId = applicationOf(before, table, f.target);
  const positionId = applicationId
    ? String(before.application![applicationId]!.positionId)
    : table === "position"
      ? f.target
      : table === "positionPhase"
        ? String(before.positionPhase![f.target]!.positionId)
        : table === "exercise"
          ? ((before.exercise![f.target]!.positionId as string | null) ?? null)
          : null;
  return { action: KINDS[f.kind].action, entity: table, entityId: f.target, positionId, applicationId };
}

/** What contains each row: deleting any of these takes the row along (`onDelete: Cascade` in prisma/schema.prisma) */
const CONTAINERS: Record<string, Record<string, string>> = {
  application: { candidateId: "candidate", positionId: "position" },
  applicationPhase: { applicationId: "application", positionPhaseId: "positionPhase" },
  phaseSession: { applicationPhaseId: "applicationPhase" },
  sessionInterviewer: { sessionId: "phaseSession" },
  sessionPreparationItem: { sessionId: "phaseSession" },
  sessionFeedback: { sessionId: "phaseSession" },
  sessionFeedbackItem: { feedbackId: "sessionFeedback" },
  exerciseAttempt: { phaseSessionId: "phaseSession", exerciseId: "exercise" },
  evaluation: { exerciseAttemptId: "exerciseAttempt" },
};
/** Whether the undo would put back a row whose container neither exists nor comes back with it */
const containerGone = (entry: Entry, state: Db): boolean =>
  Object.entries(entry.before).some(([table, rows]) =>
    Object.values(rows ?? {}).some((row) =>
      Object.entries(CONTAINERS[table] ?? {}).some(([key, container]) => {
        const id = row?.[key];
        return id != null && !state[container]?.[String(id)] && !entry.before[container]?.[String(id)];
      }),
    ),
  );

/** Why an undo must be refused, from the entry and the tables before the step; undefined: it must be accepted */
function undoRefusal(entry: Entry | undefined, before: Db): string | undefined {
  if (!entry) return CORRECTION_NOT_FOUND;
  if (entriesOf(before).some((e) => e.undoOfId === entry.id)) return ALREADY_UNDONE;
  if (entry.action === "delete" && entry.applicationId == null) return NOT_UNDOABLE;
  for (const [table, rows] of Object.entries(entry.after)) {
    for (const [id, left] of Object.entries(rows ?? {})) {
      const row = before[table]?.[id];
      const holds = left ? !!row && Object.entries(left).every(([k, v]) => AUTOMATIC.has(k) || sameCell(row[k], entryCell(v))) : !row;
      if (!holds) return CHANGED_SINCE;
    }
  }
  if (containerGone(entry, before)) return CHANGED_SINCE;
  for (const [id, back] of Object.entries(entry.before.phaseSession ?? {})) {
    if (back && ACTIVE.includes(back.status) && otherActive(before, id, back.applicationPhaseId ?? before.phaseSession?.[id]?.applicationPhaseId)) return ALREADY_ACTIVE;
  }
  return undefined;
}

/** Whether a phase holds an active session other than `id` */
const otherActive = (state: Db, id: string, phaseId: Cell): boolean =>
  Object.values(state.phaseSession ?? {}).some((row) => row.id !== id && row.applicationPhaseId === phaseId && ACTIVE.includes(row.status));

/** The refusal a correction must meet, from the plan and the tables before it; null: no rule of these laws refuses it */
function correctionRefusal(f: StepFacts, before: Db): string | undefined | null {
  if (!f.admin) return ADMIN_MESSAGE;
  if (f.blank) return REASON_MESSAGE;
  if (f.kind === "undo") return undoRefusal(entriesOf(before)[f.entryIndex] as Entry | undefined, before);
  const table = KINDS[f.kind].table!;
  if (!before[table]?.[f.target]) return NOT_FOUND;
  if (f.kind === "updatePosition" && !canOwn(f.newOwner!)) return INVALID_OWNER;
  if (f.kind === "updateSession" && ACTIVE.includes(SESSION_STATUSES[f.variant]) && otherActive(before, f.target, before.phaseSession![f.target]!.applicationPhaseId)) return ALREADY_ACTIVE;
  if (f.kind === "updateCandidate") {
    const email = candidateEmailFor(f.target, f.variant);
    const taken = Object.values(before.candidate ?? {}).some((c) => c.id !== f.target && c.email === email);
    if (taken) return DUPLICATE_EMAIL;
  }
  if (["undoStop", "undoDecision", "reopenFeedback", "backToPhase", "reopenEvaluation"].includes(f.kind)) return null;
  return undefined;
}

type Pair = { checkpoint: string; index: number; before: Db; seen: StepObserved };
function pairs(trace: ReadonlyArray<Observation>): Pair[] {
  const out: Pair[] = [];
  let before = (trace.find((o) => o.checkpoint === "seed")?.value as { db: Db } | undefined)?.db ?? {};
  for (const o of trace) {
    if (!o.checkpoint.startsWith("step ")) continue;
    const seen = o.value as StepObserved;
    out.push({ checkpoint: o.checkpoint, index: Number(o.checkpoint.slice(5)), before, seen });
    before = seen.db;
  }
  return out;
}

// ---------------------------------------------------------------- checks

const LAW_TRANSFERS = "transfers";
function checkTransfers(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  for (const { checkpoint, index, before, seen } of pairs(trace)) {
    const f = expected.steps[index]!;
    if (seen.crash) return violation(checkpoint, `crashed: ${seen.error}`, LAW_TRANSFERS);
    if (f.newOwner) {
      const position = before.position?.[f.target];
      const allowed = f.kind === "flowUpdatePosition" ? f.admin || position?.ownerId === f.actor : f.admin && !f.blank;
      const accepted = !!position && allowed && canOwn(f.newOwner);
      const verdict =
        differs(`${checkpoint} accepted`, LAW_TRANSFERS, seen.accepted, accepted) ??
        (accepted ? differs(`${checkpoint} responsible`, LAW_TRANSFERS, seen.db.position?.[f.target]?.ownerId, f.newOwner) : undefined);
      if (verdict) return verdict;
    }
    const moved = Object.keys(seen.db.position ?? {})
      .filter((id) => before.position?.[id] && before.position[id]!.ownerId !== seen.db.position![id]!.ownerId)
      .map((id) => {
        const from = before.position![id]!.ownerId as UserId;
        const to = seen.db.position![id]!.ownerId as UserId;
        return { positionId: id, fromId: from, fromName: USERS[from].name, toId: to, toName: USERS[to].name, authorId: f.actor, authorName: USERS[f.actor].name };
      });
    const recorded = newRows(before, seen.db, "positionTransfer").map(({ positionId, fromId, fromName, toId, toName, authorId, authorName }) => ({ positionId, fromId, fromName, toId, toName, authorId, authorName }));
    const verdict = differs(`${checkpoint} transfers`, LAW_TRANSFERS, recorded, moved);
    if (verdict) return verdict;
  }
  return pass;
}

const LAW_ENTRIES = "correction entries";
function checkEntries(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  for (const { checkpoint, index, before, seen } of pairs(trace)) {
    const f = expected.steps[index]!;
    if (seen.crash) return violation(checkpoint, `crashed: ${seen.error}`, LAW_ENTRIES);
    if (!f.correction) continue;
    const refusal = correctionRefusal(f, before);
    if (refusal !== null) {
      const verdict = differs(`${checkpoint} accepted`, LAW_ENTRIES, seen.accepted, refusal === undefined) ?? differs(`${checkpoint} error`, LAW_ENTRIES, seen.error, refusal);
      if (verdict) return verdict;
    }
    if (!seen.accepted) {
      const verdict = differs(`${checkpoint} tables after a refusal`, LAW_ENTRIES, seen.db, before);
      if (verdict) return verdict;
      continue;
    }
    const added = newRows(before, seen.db, "adminCorrection") as Entry[];
    const count = differs(`${checkpoint} entries added`, LAW_ENTRIES, added.length, 1);
    if (count) return count;
    const entry = added[0]!;
    const undone = f.kind === "undo" ? (entriesOf(before)[f.entryIndex] as Entry) : undefined;
    const head = differs(
      `${checkpoint} entry`,
      LAW_ENTRIES,
      { authorId: entry.authorId, authorName: entry.authorName, reason: entry.reason, action: entry.action, entity: entry.entity, entityId: entry.entityId, positionId: entry.positionId, applicationId: entry.applicationId, undoOfId: entry.undoOfId ?? null },
      { authorId: f.actor, authorName: USERS[f.actor].name, reason: f.reason, ...expectedTarget(f, before, undone), undoOfId: undone ? undone.id : null },
    );
    if (head) return head;
    // Every listed value is true: before as the tables were, after as they are,
    // and for an updated row only the columns that changed (never updatedAt)
    for (const [side, state] of [["before", before], ["after", seen.db]] as const) {
      for (const [table, rows] of Object.entries(entry[side] ?? {})) {
        for (const [id, listed] of Object.entries(rows ?? {})) {
          const row = state[table]?.[id];
          const otherRow = (side === "before" ? seen.db : before)[table]?.[id];
          const expectedKeys =
            row && otherRow ? changedColumns(before[table]![id]!, seen.db[table]![id]!).sort() : null;
          const verdict =
            differs(`${checkpoint} ${side} ${table} ${id} exists`, LAW_ENTRIES, !!row, listed !== null) ??
            (listed && row ? differs(`${checkpoint} ${side} ${table} ${id}`, LAW_ENTRIES, Object.fromEntries(Object.keys(listed).map((k) => [k, sorted(row[k] ?? null)])), Object.fromEntries(Object.entries(listed).map(([k, v]) => [k, sorted(entryCell(v))]))) : undefined) ??
            (listed && expectedKeys ? differs(`${checkpoint} ${side} ${table} ${id} exact changed columns`, LAW_ENTRIES, Object.keys(listed).sort(), expectedKeys) : undefined);
          if (verdict) return verdict;
        }
      }
    }
    // Every changed value is listed, except the rows a deletion outside an application removes with it
    const rowScopeDelete = entry.action === "delete" && entry.applicationId == null;
    for (const table of DOMAIN) {
      const ids = new Set([...Object.keys(before[table] ?? {}), ...Object.keys(seen.db[table] ?? {})]);
      for (const id of ids) {
        if (rowScopeDelete && !(table === entry.entity && id === entry.entityId)) continue;
        const was = before[table]?.[id];
        const now = seen.db[table]?.[id];
        const columns = was && now ? changedColumns(was, now) : [];
        if (was && now && columns.length === 0) continue;
        const listedBefore = entry.before?.[table]?.[id];
        const listedAfter = entry.after?.[table]?.[id];
        const verdict =
          differs(`${checkpoint} ${table} ${id} listed`, LAW_ENTRIES, listedBefore !== undefined && listedAfter !== undefined, true) ??
          differs(`${checkpoint} ${table} ${id} columns listed`, LAW_ENTRIES, columns.filter((k) => !(listedBefore && k in listedBefore && listedAfter && k in listedAfter)), []);
        if (verdict) return verdict;
      }
    }
  }
  return pass;
}

const LAW_UNDO = "undo";
function checkUndo(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  for (const { checkpoint, index, before, seen } of pairs(trace)) {
    const f = expected.steps[index]!;
    if (seen.crash) return violation(checkpoint, `crashed: ${seen.error}`, LAW_UNDO);
    if (f.kind !== "undo" || !f.admin || f.blank) continue;
    const entry = entriesOf(before)[f.entryIndex] as Entry | undefined;
    const refusal = undoRefusal(entry, before);
    const verdict = differs(`${checkpoint} accepted`, LAW_UNDO, seen.accepted, refusal === undefined) ?? differs(`${checkpoint} error`, LAW_UNDO, seen.error, refusal);
    if (verdict) return verdict;
    if (!seen.accepted || !entry) continue;
    const returned = differs(`${checkpoint} target`, LAW_UNDO, seen.returned, { action: "undo", entity: entry.entity, entityId: entry.entityId, positionId: entry.positionId, applicationId: entry.applicationId });
    if (returned) return returned;
    for (const [table, rows] of Object.entries(entry.before)) {
      for (const [id, listed] of Object.entries(rows ?? {})) {
        const row = seen.db[table]?.[id];
        const restored =
          differs(`${checkpoint} ${table} ${id} back`, LAW_UNDO, !!row, listed !== null) ??
          (listed && row ? differs(`${checkpoint} ${table} ${id} values`, LAW_UNDO, Object.fromEntries(Object.keys(listed).map((k) => [k, sorted(row[k] ?? null)])), Object.fromEntries(Object.entries(listed).map(([k, v]) => [k, sorted(entryCell(v))]))) : undefined);
        if (restored) return restored;
      }
    }
  }
  return pass;
}

const DECISION_COLUMNS = {
  applicationPhase: { primary: "outcome", columns: ["outcome", "reasonId", "note"] },
  application: { primary: "decision", columns: ["decision", "decisionReasonId", "decisionNote", "decisionSalary", "decisionContractType", "decisionDailyRate", "decisionDurationMonths"] },
} as const;

/** The decision columns a step writes, derived from the command and the row before it (never from production's result) */
function intendedDecision(f: StepFacts, was: Record<string, Cell>): Record<string, Cell> {
  if (f.kind === "updatePhase") return PHASE_EDITS[f.variant] as unknown as Record<string, Cell>;
  if (f.kind === "updateDecision") return DECISION_EDITS[f.variant] as unknown as Record<string, Cell>;
  const stage = STAGES[f.variant]!;
  if (was.decision !== null && (stage === "triage" || stage === "in_phases")) {
    return DECISION_EDITS[0] as unknown as Record<string, Cell>;
  }
  return was;
}

const LAW_DECIDER = "decider";
function checkDecider(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  for (const { checkpoint, index, before, seen } of pairs(trace)) {
    const f = expected.steps[index]!;
    if (seen.crash) return violation(checkpoint, `crashed: ${seen.error}`, LAW_DECIDER);
    if (!["updatePhase", "updateDecision", "updateApplication"].includes(f.kind) || !seen.accepted) continue;
    const table = KINDS[f.kind].table as keyof typeof DECISION_COLUMNS;
    const was = before[table]?.[f.target];
    const now = seen.db[table]?.[f.target];
    if (!was || !now) continue;
    const { primary, columns } = DECISION_COLUMNS[table];
    const next = intendedDecision(f, was);
    const changed = columns.some((k) => !sameCell(was[k], next[k]));
    const want = !changed
      ? { decidedBy: was.decidedBy ?? null, decidedAt: was.decidedAt ?? null }
      : next[primary] == null
        ? { decidedBy: null, decidedAt: null }
        : { decidedBy: f.actor, decidedAt: f.time };
    const verdict =
      differs(`${checkpoint} ${table} ${f.target} decision`, LAW_DECIDER, Object.fromEntries(columns.map((k) => [k, now[k] ?? null])), Object.fromEntries(columns.map((k) => [k, next[k] ?? null]))) ??
      differs(`${checkpoint} ${table} ${f.target} author`, LAW_DECIDER, { decidedBy: now.decidedBy ?? null, decidedAt: now.decidedAt ?? null }, want);
    if (verdict) return verdict;
  }
  return pass;
}

// ---------------------------------------------------------------- reach

function reached(plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): string[] {
  const states = new Set<string>();
  /** The tables right after each entry was recorded, by entry id */
  const tablesAfter = new Map<string, Db>();
  for (const { index, before, seen } of pairs(trace)) {
    const f = expected.steps[index]!;
    const added = newRows(before, seen.db, "adminCorrection") as Entry[];
    const entry = added[0];
    if (entry) tablesAfter.set(String(entry.id), seen.db);
    if (f.newOwner) {
      const was = before.position?.[f.target]?.ownerId;
      if (!seen.accepted) states.add("transfer refused");
      else if (was === f.newOwner) states.add("save keeping the owner");
      else states.add(f.kind === "flowUpdatePosition" ? "owner transferred by the responsible" : "owner transferred by an admin");
    }
    if (!f.correction || seen.crash) continue;
    if (!seen.accepted) {
      if (seen.error === REASON_MESSAGE) states.add("correction refused without a reason");
      if (seen.error === ADMIN_MESSAGE) states.add("correction refused to a non-admin");
      if (seen.error === NOT_FOUND) states.add("correction of a missing row refused");
      if (seen.error === DUPLICATE_EMAIL) states.add("candidate duplicate email refused");
      if (seen.error === CHANGED_SINCE) states.add(containerGone(entriesOf(before)[f.entryIndex] as Entry, before) ? "undo refused: container gone" : "undo refused: changed since");
      if (seen.error === ALREADY_ACTIVE) states.add(f.kind === "undo" ? "undo refused: another session is active" : "second active session refused");
      if (seen.error === ALREADY_UNDONE) states.add("undo refused: already undone");
      if (seen.error === NOT_UNDOABLE) states.add("undo refused: deletion not undoable");
      if (seen.error === CORRECTION_NOT_FOUND) states.add("undo refused: missing entry");
      continue;
    }
    if (!entry) continue;
    if (entry.applicationId != null && f.kind !== "undo") states.add("application correction recorded");
    if (entry.applicationId == null && f.kind !== "undo") states.add("row-scope correction recorded");
    if (entry.action === "delete" && entry.applicationId != null && Object.values(entry.before).reduce((n, rows) => n + Object.keys(rows ?? {}).length, 0) > 2) {
      states.add("deletion recorded with the rows it removed");
    }
    if (["undoStop", "undoDecision", "reopenFeedback", "backToPhase", "reopenEvaluation"].includes(f.kind)) states.add("guided correction recorded");
    if (f.kind === "reopenEvaluation") states.add("exercise evaluation reopened");
    if (f.kind === "undo") {
      states.add("correction undone");
      const undone = entriesOf(before)[f.entryIndex] as Entry;
      if (undone.action === "undo") states.add("undo of an undo");
      const then = tablesAfter.get(String(undone.id));
      const resaved = Object.entries(undone.after).some(([table, rows]) =>
        Object.entries(rows ?? {}).some(([id, row]) => row && then?.[table]?.[id] && !sameCell(then[table][id].updatedAt, before[table]?.[id]?.updatedAt)),
      );
      if (resaved) states.add("undo accepted after a save of the same values");
      if (Object.values(undone.after).some((rows) => Object.values(rows ?? {}).some((row) => row === null))) states.add("deleted rows restored by an undo");
      if (undone.entity === "position") {
        const hadTransfer = Object.values(undone.before.position ?? {}).some((row) => row && "ownerId" in row);
        states.add(hadTransfer ? "undo of a transfer" : "undo of a position edit without transfer");
      }
      if (undone.entity === "application") {
        states.add("Json column restored to null");
      }
    }
    if (f.kind === "updatePhase" || f.kind === "updateDecision" || f.kind === "updateApplication") {
      const table = KINDS[f.kind].table as keyof typeof DECISION_COLUMNS;
      const { primary, columns } = DECISION_COLUMNS[table];
      const was = before[table]?.[f.target];
      if (was) {
        const next = intendedDecision(f, was);
        const changed = columns.some((k) => !sameCell(was[k], next[k]));
        if (!changed) states.add("decision fields unchanged");
        else if (table === "application") states.add("final decision changed by an admin");
        else states.add(next[primary] == null ? "phase outcome cleared by an admin" : "phase outcome set by an admin");
      }
    }
  }
  void plan;
  return [...states];
}

// ---------------------------------------------------------------- calibrations

type Edit = (seen: StepObserved) => StepObserved;
const editStep = (trace: ReadonlyArray<Observation>, index: number, edit: Edit) =>
  trace.map((o) => (o.checkpoint === `step ${index}` ? { ...o, value: edit(structuredClone(o.value) as StepObserved) } : o));
const lastEntry = (seen: StepObserved) => entriesOf(seen.db).at(-1) as Entry;

const common = { histories, resolve, model, reached, driver };

describe("history of transfers and corrections", () => {
  oracleProperty({
    ...common,
    owns: ["lib/services/history.ts", "lib/services/admin-corrections.ts#adminUpdatePosition", "lib/services/positions.ts#updatePosition"],
    id: "history/transfers",
    law: {
      statement:
        "For every accepted change of a position's responsible, by the responsible or an admin, from the dashboard, the admin area or an undo, exactly one transfer is recorded with the position, the old and the new responsible, the author and their names; a save that keeps the responsible, or a refused one, records none.",
      authority: AUTHORITY,
      limits: "Users and their names do not change during a history; the confirmation the dashboard asks before a transfer is not driven.",
    },
    check: checkTransfers,
    calibrations: [
      {
        name: "transfer not recorded",
        law: LAW_TRANSFERS,
        history: { constructed: "transfers by the responsible and by an admin" },
        corrupt: (trace) => editStep(trace, 0, (seen) => ({ ...seen, db: { ...seen.db, positionTransfer: {} } })),
      },
    ],
  });

  oracleProperty({
    ...common,
    owns: ["lib/services/history.ts", "lib/services/admin-corrections.ts", "lib/services/positions.ts#updatePosition"],
    id: "history/entries",
    law: {
      statement:
        "For every admin correction, raw or guided, and every undo: without an admin or a reason it is refused; refused for any reason, it writes nothing; accepted, it records exactly one entry with the author, the trimmed reason, the action and the target, whose values before and after are the true ones and include every value the correction changed.",
      authority: AUTHORITY,
      limits: "The deletion of a phase of the path lists the deleted row only, not the application phases removed with it; `updatedAt` is not a correction's value.",
    },
    check: checkEntries,
    calibrations: [
      {
        name: "a refused correction records an entry",
        law: LAW_ENTRIES,
        history: { constructed: "refused corrections" },
        corrupt: (trace) => editStep(trace, 0, (seen) => ({ ...seen, db: { ...seen.db, adminCorrection: { ghost: { id: "ghost" } } } })),
      },
      {
        name: "a deletion lists the session but not its feedback",
        law: LAW_ENTRIES,
        history: { constructed: "a deletion undone" },
        corrupt: (trace) =>
          editStep(trace, 0, (seen) => {
            const entry = lastEntry(seen);
            delete entry.before.sessionFeedback;
            delete entry.after.sessionFeedback;
            return seen;
          }),
      },
    ],
  });

  oracleProperty({
    ...common,
    owns: ["lib/services/active-session.ts", "lib/services/history.ts", "lib/services/admin-corrections.ts", "lib/services/positions.ts#updatePosition"],
    id: "history/undo",
    law: {
      statement:
        "For every undo of an entry: it is refused when the entry does not exist, was undone already, deleted a row outside an application, lists a value the tables no longer hold, puts back a row whose container (what takes it along when deleted) no longer exists, or would put a session back to scheduled or in progress while another of its phase is; accepted, every row the entry lists gets back its values before (a row created by the correction is gone, a row it deleted is back), a later save that changed no value (only its update time) does not block it, and it returns the entry's target: entity, id, position and application.",
      authority: AUTHORITY,
      limits: "An undo by a non-admin or without a reason is judged by the entries law. Users and reasons are never deleted during a history.",
    },
    check: checkUndo,
    calibrations: [
      {
        name: "the feedback of a deleted session not restored",
        law: LAW_UNDO,
        history: { constructed: "a deletion undone" },
        corrupt: (trace) => editStep(trace, 1, (seen) => ({ ...seen, db: { ...seen.db, sessionFeedback: Object.fromEntries(Object.entries(seen.db.sessionFeedback ?? {}).filter(([id]) => id !== "f12a")) } })),
      },
      {
        name: "undo refused after a save of the same values",
        law: LAW_UNDO,
        history: { constructed: "an undo after a save of the same values" },
        corrupt: (trace) => editStep(trace, 2, (seen) => ({ ...seen, accepted: false, error: CHANGED_SINCE, returned: undefined })),
      },
      {
        name: "undo returns no target",
        law: LAW_UNDO,
        history: { constructed: "a deletion undone" },
        corrupt: (trace) => editStep(trace, 1, (seen) => ({ ...seen, returned: undefined })),
      },
      {
        name: "undo accepted beside another active session",
        law: LAW_UNDO,
        history: { constructed: "an undo that would leave two active sessions" },
        corrupt: (trace) => editStep(trace, 5, (seen) => ({ ...seen, accepted: true, error: undefined })),
      },
      {
        name: "undo accepted without the container",
        law: LAW_UNDO,
        history: { constructed: "a reopened evaluation whose phase left the path" },
        corrupt: (trace) => editStep(trace, 2, (seen) => ({ ...seen, accepted: true, error: undefined })),
      },
      {
        name: "undo accepted after a later edit",
        law: LAW_UNDO,
        history: { constructed: "an undo after a later edit" },
        corrupt: (trace) => editStep(trace, 2, (seen) => ({ ...seen, accepted: true, error: undefined })),
      },
    ],
  });

  oracleProperty({
    ...common,
    owns: ["lib/services/admin-corrections.ts#adminUpdateApplicationPhase", "lib/services/admin-corrections.ts#adminUpdateDecision", "lib/services/admin-corrections.ts#adminUpdateApplication"],
    id: "history/decider",
    law: {
      statement:
        "For every phase outcome or final decision an admin sets or changes (outcome, reason, note; decision, reason, note and terms), the admin is its author and the moment of the correction its date; when the admin clears it, author and date are cleared; a correction that leaves it as it was keeps its author and date.",
      authority: AUTHORITY,
      limits: "Guided corrections clear the decision they undo (guided-corrections oracle); an undo puts back the author it recorded.",
    },
    check: checkDecider,
    calibrations: [
      {
        name: "the old author kept",
        law: LAW_DECIDER,
        history: { constructed: "admin decisions" },
        corrupt: (trace) => editStep(trace, 0, (seen) => ({ ...seen, db: { ...seen.db, applicationPhase: { ...seen.db.applicationPhase, ap12: { ...seen.db.applicationPhase!.ap12!, decidedBy: null, decidedAt: null } } } })),
      },
    ],
  });
});

describe("reads of history", () => {
  oracleProperty({
    owns: [
      "lib/services/admin-corrections.ts",
      "lib/services/history.ts",
      "lib/services/positions.ts#updatePosition",
    ],
    ...projectedReads({
      id: "history/projected-reads",
      histories,
      resolve,
      driver,
      wholeRows: { "lib/services/history.ts#rowsOf": "records every column of the rows a correction can change, so undo can restore them" },
    }),
    check: checkProjectedReads,
  });
});
