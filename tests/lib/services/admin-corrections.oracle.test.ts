/**
 * This oracle owns what the admin's corrections of a session or a feedback
 * write and return: the stored row holds exactly the values entered, an
 * unknown id is refused without a write, and the result names the
 * application, candidate, position, session and phase the correction touched
 * (the admin actions refresh the caches of those ids). It owns
 * `adminUpdateSession`, `adminDeleteSession`, `adminUpdateFeedback` and
 * `adminDeleteFeedback` in lib/services/admin-corrections.ts.
 *
 * ```ts
 * adminUpdateSession(prisma, "s3", { scheduledAt: "2026-12-10T10:00:00+01:00", durationMinutes: 90, meetingUrl: null, status: "cancelled" })
 * // → session s3 stored at 09:00Z, 90 minutes, no link, cancelled; { applicationId: "app2", candidateId: "c2", positionId: "pos2", sessionId: "s3", applicationPhaseId: "ap2" }
 * adminUpdateFeedback(prisma, "f1", { opinion: "no", notes: "x", exerciseOutcome: null, reopen: true })
 * // → f1 holds the opinion "no", notes "x", no outcome, draft, no submission time
 * adminUpdateFeedback(prisma, "f1", { opinion: null, notes: null, exerciseOutcome: "partial", reopen: false })
 * // → f1 keeps its status and submission time
 * adminDeleteSession(prisma, "nope") // → refused: "Elemento non trovato"; nothing changes
 * adminUpdateSession(prisma, "s1", { …, status: "scheduled" }) // → refused while s2, of the same phase, is scheduled
 * ```
 *
 * Which row does a correction touch? Every correction first reads its target
 * to find the ids it returns, then writes. A read or a write that loses its
 * `where` still finds a row (the first one), so a correction of the second
 * application's session can return the first application's ids, or change
 * the wrong row, while the right row looks untouched. The histories always
 * hold two applications of two positions and correct any of their rows.
 *
 * The laws. Values stored: after every correction, every session and
 * feedback row holds the values the corrections so far entered for it (the
 * instant of `scheduledAt` whatever its offset, the duration, the link as
 * entered, `""` included, the status; the opinion, the notes and the outcome,
 * and with `reopen` a draft with no submission time, without it the status
 * and submission time it had), a deleted row is gone, deleting a session
 * removes its feedback, and rows no correction named keep their values. A
 * correction of an id that does not exist (never there, or already deleted)
 * is refused with "Elemento non trovato" and writes nothing. Refs returned:
 * an accepted correction returns the ids of its target's application,
 * candidate, position, session and phase (and the feedback's own id).
 * Decision by Paolo Bernardini (GitHub violabg), 2026-12-09, on the header of
 * admin-corrections.ts ("any field of any entity, in any state"). One active
 * session: a correction that would leave a session scheduled or in progress
 * while another of its phase is too is refused with "La fase ha già una
 * sessione attiva" and writes nothing; an ended or cancelled other session
 * does not count. Decision by Paolo Bernardini (GitHub violabg), 2026-12-23.
 *
 * How the oracle knows. The model replays the corrections on a plain copy of
 * the seeded rows and knows, from the seed, which application each row
 * belongs to. The driver runs the real services against the in-memory
 * database (tests/mocks/memory-prisma.ts) and reads back every seeded row
 * after each step. The phase status and the feedback drafts a correction
 * creates for a started session belong to the whole-turn oracle
 * (turn.oracle.test.ts), so a row this oracle did not seed is not judged.
 *
 * Limits: the values come from the admin form's schema, which the action
 * checks before the service runs; the service is driven with values that
 * schema accepts. The other admin corrections (positions, candidates,
 * applications, phases, decisions, exercises) are not covered.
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
  adminDeleteFeedback,
  adminDeleteSession,
  adminUpdateFeedback,
  adminUpdateSession,
} from "@/lib/services/admin-corrections";
import { UserError } from "@/lib/services/user-error";

const AUTHORITY =
  'Decision by Paolo Bernardini (GitHub violabg), 2026-12-09, on the header of lib/services/admin-corrections.ts ("Writes of the admin area: any field of any entity, in any state"): a correction stores exactly the values entered, refuses an unknown id, and returns the ids of what it touched. Decision by Paolo Bernardini (GitHub violabg), 2026-12-23: a correction never leaves two active sessions in a phase';

// ---------------------------------------------------------------- the seed

const STATUSES = ["scheduled", "in_progress", "completed", "cancelled", "no_show"] as const;
const OPINIONS = ["yes", "unsure", "no"] as const;
const OUTCOMES = ["positive", "partial", "negative", "not_taken"] as const;
const LINKS = [null, "", "https://meet.example.com/abc"] as const;
const OFFSETS = [-300, 0, 60, 330] as const;
const NOT_FOUND = "Elemento non trovato";
const ALREADY_ACTIVE = "La fase ha già una sessione attiva";
const ACTIVE: readonly string[] = ["scheduled", "in_progress"];
const ADMIN = "adm";

type SessionRow = { scheduledAt: number; durationMinutes: number; meetingUrl: string | null; status: string };
type FeedbackRow = { opinion: string | null; notes: string | null; exerciseOutcome: string | null; status: string; submitted: boolean };

/** Which application, candidate, position and phase each seeded session belongs to */
const OWNERS = {
  s1: { applicationId: "app1", candidateId: "c1", positionId: "pos1", applicationPhaseId: "ap1" },
  s2: { applicationId: "app1", candidateId: "c1", positionId: "pos1", applicationPhaseId: "ap1" },
  s3: { applicationId: "app2", candidateId: "c2", positionId: "pos2", applicationPhaseId: "ap2" },
  s4: { applicationId: "app2", candidateId: "c2", positionId: "pos2", applicationPhaseId: "ap2" },
} as const;
type SessionId = keyof typeof OWNERS;
const SESSION_IDS = Object.keys(OWNERS) as SessionId[];

const T0 = Date.UTC(2026, 11, 1, 9);
const SEED_SESSIONS: Record<SessionId, SessionRow & { panel: string[] }> = {
  s1: { scheduledAt: T0, durationMinutes: 60, meetingUrl: null, status: "completed", panel: ["u1", "u2"] },
  s2: { scheduledAt: T0 + 86_400_000, durationMinutes: 45, meetingUrl: "https://meet.example.com/s2", status: "scheduled", panel: ["u1"] },
  s3: { scheduledAt: T0 + 3_600_000, durationMinutes: 30, meetingUrl: null, status: "in_progress", panel: ["u1"] },
  s4: { scheduledAt: T0 + 7_200_000, durationMinutes: 90, meetingUrl: "https://meet.example.com/s4", status: "completed", panel: ["u2"] },
};
const SEED_FEEDBACK: Record<string, FeedbackRow & { sessionId: SessionId; interviewerId: string }> = {
  f1: { sessionId: "s1", interviewerId: "u1", opinion: "yes", notes: "Bene", exerciseOutcome: "positive", status: "submitted", submitted: true },
  f2: { sessionId: "s1", interviewerId: "u2", opinion: null, notes: null, exerciseOutcome: null, status: "draft", submitted: false },
  f3: { sessionId: "s3", interviewerId: "u1", opinion: null, notes: "In corso", exerciseOutcome: null, status: "draft", submitted: false },
  f4: { sessionId: "s4", interviewerId: "u2", opinion: "no", notes: null, exerciseOutcome: "negative", status: "submitted", submitted: true },
};
const FEEDBACK_IDS = Object.keys(SEED_FEEDBACK);

const seededSession = (id: SessionId): SessionRow => {
  const { panel: _panel, ...row } = SEED_SESSIONS[id];
  return row;
};
const seededFeedback = (id: string): FeedbackRow => {
  const { sessionId: _s, interviewerId: _i, ...row } = SEED_FEEDBACK[id]!;
  return row;
};

// ---------------------------------------------------------------- histories

const KINDS = ["updateSession", "deleteSession", "updateFeedback", "deleteFeedback"] as const;

/** `target` picks a seeded row; the last value is an id that never existed */
type Step = {
  kind: number;
  target: number;
  minute: number;
  offset: number;
  duration: number;
  link: number;
  status: number;
  opinion: number;
  notes: string | null;
  outcome: number;
  reopen: boolean;
};
type History = { steps: Step[] };

const stepArbitrary = fc.record({
  kind: fc.integer({ min: 0, max: KINDS.length - 1 }),
  target: fc.integer({ min: 0, max: 4 }),
  minute: fc.integer({ min: 0, max: 60 * 24 * 365 }),
  offset: fc.integer({ min: 0, max: OFFSETS.length - 1 }),
  duration: fc.integer({ min: 10, max: 480 }),
  link: fc.integer({ min: 0, max: LINKS.length - 1 }),
  status: fc.integer({ min: 0, max: STATUSES.length - 1 }),
  opinion: fc.integer({ min: 0, max: OPINIONS.length }),
  notes: fc.option(fc.string({ maxLength: 12 }), { nil: null }),
  outcome: fc.integer({ min: 0, max: OUTCOMES.length }),
  reopen: fc.boolean(),
});
const historyArbitrary = fc.record({ steps: fc.array(stepArbitrary, { minLength: 1, maxLength: 10 }) });

type Correction =
  | { kind: "updateSession"; id: string; at: number; input: { scheduledAt: string; durationMinutes: number; meetingUrl: string | null; status: (typeof STATUSES)[number] } }
  | { kind: "deleteSession"; id: string }
  | { kind: "updateFeedback"; id: string; input: { opinion: (typeof OPINIONS)[number] | null; notes: string | null; exerciseOutcome: (typeof OUTCOMES)[number] | null; reopen: boolean } }
  | { kind: "deleteFeedback"; id: string };
type Plan = { history: History; corrections: Correction[] };

/** The instant `at`, written as the admin form sends it: local time with an offset */
function withOffset(at: number, offsetMinutes: number) {
  const local = new Date(at + offsetMinutes * 60_000).toISOString().slice(0, 19);
  const sign = offsetMinutes < 0 ? "-" : "+";
  const abs = Math.abs(offsetMinutes);
  return `${local}${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}

function resolve(history: History): Plan {
  return {
    history,
    corrections: history.steps.map((step): Correction => {
      const kind = KINDS[step.kind]!;
      const sessionId = SESSION_IDS[step.target] ?? "missing-session";
      const feedbackId = FEEDBACK_IDS[step.target] ?? "missing-feedback";
      switch (kind) {
        case "updateSession": {
          const at = T0 + step.minute * 60_000;
          return {
            kind,
            id: sessionId,
            at,
            input: { scheduledAt: withOffset(at, OFFSETS[step.offset]!), durationMinutes: step.duration, meetingUrl: LINKS[step.link]!, status: STATUSES[step.status]! },
          };
        }
        case "deleteSession":
          return { kind, id: sessionId };
        case "updateFeedback":
          return { kind, id: feedbackId, input: { opinion: OPINIONS[step.opinion] ?? null, notes: step.notes, exerciseOutcome: OUTCOMES[step.outcome] ?? null, reopen: step.reopen } };
        case "deleteFeedback":
          return { kind, id: feedbackId };
      }
    }),
  };
}

const s = (kind: (typeof KINDS)[number], target: number, rest: Partial<Step> = {}): Step => ({
  kind: KINDS.indexOf(kind),
  target,
  minute: 90,
  offset: 2,
  duration: 75,
  link: 1,
  status: 3,
  opinion: 1,
  notes: "corretto",
  outcome: 1,
  reopen: false,
  ...rest,
});

const constructed = [
  {
    name: "second application's session corrected",
    enters: ["session of the second application updated", "offset other than UTC", "empty link stored"],
    build: (): History => ({ steps: [s("updateSession", 2, { offset: 2, link: 1 }), s("updateSession", 3, { offset: 0, link: 0, status: 2 })] }),
  },
  {
    name: "feedback reopened, then kept",
    enters: ["submitted feedback reopened", "feedback updated without reopen", "feedback of the second application updated"],
    build: (): History => ({ steps: [s("updateFeedback", 3, { reopen: true }), s("updateFeedback", 0, { reopen: false, notes: null, outcome: 4 })] }),
  },
  {
    name: "deleted rows, then corrected again",
    enters: ["session deleted", "feedback deleted", "correction of a deleted row refused", "feedback gone with its session"],
    build: (): History => ({ steps: [s("deleteSession", 0), s("updateFeedback", 0), s("deleteFeedback", 3), s("deleteFeedback", 3), s("updateSession", 0)] }),
  },
  {
    name: "ids that never existed",
    enters: ["unknown id refused"],
    build: (): History => ({ steps: [s("updateSession", 4), s("deleteSession", 4), s("updateFeedback", 4), s("deleteFeedback", 4)] }),
  },
  {
    // s1 is held and s2 planned, in the same phase: s1 goes back only once s2 no longer stands
    name: "a held session put back while another is planned",
    enters: ["second active session refused", "session put back once the other ended"],
    build: (): History => ({ steps: [s("updateSession", 0, { status: 0 }), s("updateSession", 0, { status: 1 }), s("updateSession", 1, { status: 0 }), s("updateSession", 1, { status: 4 }), s("updateSession", 0, { status: 0 })] }),
  },
];

const STATES = [
  "second active session refused",
  "session put back once the other ended",
  "session of the second application updated",
  "offset other than UTC",
  "empty link stored",
  "submitted feedback reopened",
  "feedback updated without reopen",
  "feedback of the second application updated",
  "session deleted",
  "feedback deleted",
  "feedback gone with its session",
  "correction of a deleted row refused",
  "unknown id refused",
];

const histories = { arbitrary: historyArbitrary, states: STATES, runs: 60, fixedSeeds: [20261209], constructed };

// ---------------------------------------------------------------- model

type Rows = { sessions: Record<string, SessionRow | null>; feedback: Record<string, FeedbackRow | null> };
type Refs = Record<string, string>;
type StepExpected = { accepted: boolean; error?: string; refs?: Refs; rows: Rows };
type Expected = { steps: StepExpected[]; states: string[] };

const clone = <T>(value: T): T => structuredClone(value);

function model(plan: Plan): Expected {
  const rows: Rows = {
    sessions: Object.fromEntries(SESSION_IDS.map((id) => [id, seededSession(id)])),
    feedback: Object.fromEntries(FEEDBACK_IDS.map((id) => [id, seededFeedback(id)])),
  };
  const states = new Set<string>();
  const steps: StepExpected[] = [];
  const ownerOf = (id: string) => OWNERS[id as SessionId];

  for (const c of plan.corrections) {
    const isSession = c.kind === "updateSession" || c.kind === "deleteSession";
    const exists = isSession ? rows.sessions[c.id] != null : rows.feedback[c.id] != null;
    if (!exists) {
      states.add(c.id.startsWith("missing") ? "unknown id refused" : "correction of a deleted row refused");
      steps.push({ accepted: false, error: NOT_FOUND, rows: clone(rows) });
      continue;
    }
    if (c.kind === "updateSession" && ACTIVE.includes(c.input.status)) {
      const phase = ownerOf(c.id).applicationPhaseId;
      const others = SESSION_IDS.filter((id) => id !== c.id && ownerOf(id).applicationPhaseId === phase);
      if (others.some((id) => ACTIVE.includes(rows.sessions[id]?.status ?? ""))) {
        states.add("second active session refused");
        steps.push({ accepted: false, error: ALREADY_ACTIVE, rows: clone(rows) });
        continue;
      }
      if (!ACTIVE.includes(rows.sessions[c.id]!.status)) states.add("session put back once the other ended");
    }
    const sessionId = isSession ? c.id : SEED_FEEDBACK[c.id]!.sessionId;
    const refs: Refs = { ...ownerOf(sessionId), sessionId, ...(isSession ? {} : { feedbackId: c.id }) };
    switch (c.kind) {
      case "updateSession":
        rows.sessions[c.id] = { scheduledAt: c.at, durationMinutes: c.input.durationMinutes, meetingUrl: c.input.meetingUrl, status: c.input.status };
        if (ownerOf(c.id).applicationId === "app2") states.add("session of the second application updated");
        if (!c.input.scheduledAt.endsWith("+00:00")) states.add("offset other than UTC");
        if (c.input.meetingUrl === "") states.add("empty link stored");
        break;
      case "deleteSession":
        rows.sessions[c.id] = null;
        states.add("session deleted");
        for (const [id, fb] of Object.entries(SEED_FEEDBACK)) {
          if (fb.sessionId === c.id && rows.feedback[id]) {
            rows.feedback[id] = null;
            states.add("feedback gone with its session");
          }
        }
        break;
      case "updateFeedback": {
        const before = rows.feedback[c.id]!;
        if (c.input.reopen && before.status === "submitted") states.add("submitted feedback reopened");
        if (!c.input.reopen) states.add("feedback updated without reopen");
        if (ownerOf(sessionId).applicationId === "app2") states.add("feedback of the second application updated");
        rows.feedback[c.id] = {
          opinion: c.input.opinion,
          notes: c.input.notes,
          exerciseOutcome: c.input.exerciseOutcome,
          status: c.input.reopen ? "draft" : before.status,
          submitted: c.input.reopen ? false : before.submitted,
        };
        break;
      }
      case "deleteFeedback":
        rows.feedback[c.id] = null;
        states.add("feedback deleted");
        break;
    }
    steps.push({ accepted: true, refs, rows: clone(rows) });
  }
  return { steps, states: [...states] };
}

// ---------------------------------------------------------------- driver

function seed() {
  memoryPrisma.load({
    user: [
      ...["owner", "u1", "u2"].map((id) => ({ id, name: id, banned: false })),
      { id: ADMIN, name: "Ada", actor: "admin", banned: false, emailVerified: true },
    ],
    candidate: ["c1", "c2"].map((id) => ({ id, firstName: id, lastName: "Neri", doNotContact: false })),
    position: ["pos1", "pos2"].map((id) => ({ id, title: id, ownerId: "owner", engagementType: "internal", status: "open" })),
    positionPhase: ["pos1", "pos2"].map((positionId, i) => ({ id: `p${i + 1}`, positionId, name: "Tecnico", type: "technical", order: 1 })),
    application: ["app1", "app2"].map((id, i) => ({ id, candidateId: `c${i + 1}`, positionId: `pos${i + 1}`, stage: "in_phases", decision: null, createdAt: new Date(i) })),
    applicationPhase: ["ap1", "ap2"].map((id, i) => ({ id, applicationId: `app${i + 1}`, positionPhaseId: `p${i + 1}`, status: "session_planned" })),
    phaseSession: SESSION_IDS.map((id) => {
      const { panel: _panel, scheduledAt, ...row } = SEED_SESSIONS[id];
      return { id, applicationPhaseId: OWNERS[id].applicationPhaseId, scheduledAt: new Date(scheduledAt), sequence: 0, startedAt: null, endedAt: null, createdAt: new Date(0), ...row };
    }),
    sessionInterviewer: SESSION_IDS.flatMap((id) => SEED_SESSIONS[id].panel.map((userId) => ({ id: `${id}-${userId}`, sessionId: id, userId }))),
    sessionFeedback: FEEDBACK_IDS.map((id) => {
      const { submitted, ...row } = SEED_FEEDBACK[id]!;
      return { id, ...row, practicalInfo: null, submittedAt: submitted ? new Date(T0) : null, createdAt: new Date(0) };
    }),
  });
}

function readRows(): Rows {
  const db = memoryPrisma.snapshot();
  const session = (id: string): SessionRow | null => {
    const row = db.phaseSession?.find((x) => x.id === id);
    return row
      ? { scheduledAt: (row.scheduledAt as Date).getTime(), durationMinutes: row.durationMinutes as number, meetingUrl: (row.meetingUrl as string | null) ?? null, status: row.status as string }
      : null;
  };
  const feedback = (id: string): FeedbackRow | null => {
    const row = db.sessionFeedback?.find((x) => x.id === id);
    return row
      ? { opinion: (row.opinion as string | null) ?? null, notes: (row.notes as string | null) ?? null, exerciseOutcome: (row.exerciseOutcome as string | null) ?? null, status: row.status as string, submitted: row.submittedAt != null }
      : null;
  };
  return {
    sessions: Object.fromEntries(SESSION_IDS.map((id) => [id, session(id)])),
    feedback: Object.fromEntries(FEEDBACK_IDS.map((id) => [id, feedback(id)])),
  };
}

const admin = memoryPrisma.client as unknown as Parameters<typeof adminDeleteSession>[0];
/** Every correction is an admin's, with a reason (judged by history.oracle.test.ts) */
const CORRECTION = { actor: { userId: ADMIN, role: "admin" as const }, reason: "Correzione" };

async function apply(c: Correction): Promise<unknown> {
  switch (c.kind) {
    case "updateSession":
      return adminUpdateSession(admin, CORRECTION, c.id, c.input);
    case "deleteSession":
      return adminDeleteSession(admin, CORRECTION, c.id);
    case "updateFeedback":
      return adminUpdateFeedback(admin, CORRECTION, c.id, c.input);
    case "deleteFeedback":
      return adminDeleteFeedback(admin, CORRECTION, c.id);
  }
}

type StepObserved = { accepted: boolean; error?: string; crash?: boolean; refs?: unknown; rows: Rows };

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  seed();
  for (const [i, c] of plan.corrections.entries()) {
    let outcome: Omit<StepObserved, "rows">;
    try {
      outcome = { accepted: true, refs: { ...((await apply(c)) as object) } };
    } catch (error) {
      outcome = { accepted: false, error: String((error as Error).message ?? error), crash: !(error instanceof UserError) };
    }
    observe(`step ${i}`, { ...outcome, rows: readRows() });
  }
}

// ---------------------------------------------------------------- checks

const stepsOf = (trace: ReadonlyArray<Observation>) =>
  trace.filter((o) => o.checkpoint.startsWith("step ")).map((o) => ({ checkpoint: o.checkpoint, index: Number(o.checkpoint.slice(5)), seen: o.value as StepObserved }));

const LAW_VALUES = "values stored";
function checkValues(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  for (const { checkpoint, index, seen } of stepsOf(trace)) {
    const want = expected.steps[index]!;
    if (seen.crash) return violation(checkpoint, `crashed: ${seen.error}`, LAW_VALUES);
    const verdict =
      differs(`${checkpoint} accepted`, LAW_VALUES, seen.accepted, want.accepted) ??
      differs(`${checkpoint} error`, LAW_VALUES, seen.error, want.error) ??
      differs(`${checkpoint} rows`, LAW_VALUES, seen.rows, want.rows);
    if (verdict) return verdict;
  }
  return pass;
}

const LAW_REFS = "refs returned";
function checkRefs(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  for (const { checkpoint, index, seen } of stepsOf(trace)) {
    const want = expected.steps[index]!;
    if (seen.crash) return violation(checkpoint, `crashed: ${seen.error}`, LAW_REFS);
    if (!want.accepted) continue;
    const verdict = differs(`${checkpoint} accepted`, LAW_REFS, seen.accepted, true) ?? differs(`${checkpoint} refs`, LAW_REFS, seen.refs, want.refs);
    if (verdict) return verdict;
  }
  return pass;
}

// ---------------------------------------------------------------- calibrations

const editStep = (trace: ReadonlyArray<Observation>, index: number, edit: (seen: StepObserved) => StepObserved) =>
  trace.map((o) => (o.checkpoint === `step ${index}` ? { ...o, value: edit(o.value as StepObserved) } : o));

const common = {
  histories,
  resolve,
  model: (plan: Plan) => model(plan),
  reached: (_plan: Plan, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states,
  driver,
};

describe("admin corrections of sessions and feedback", () => {
  oracleProperty({
    ...common,
    owns: [
      "lib/services/active-session.ts",
      "lib/services/admin-corrections.ts#adminUpdateSession",
      "lib/services/admin-corrections.ts#adminDeleteSession",
      "lib/services/admin-corrections.ts#adminUpdateFeedback",
      "lib/services/admin-corrections.ts#adminDeleteFeedback",
    ],
    id: "admin-corrections/values",
    law: {
      statement:
        "After every correction of a session or a feedback, every seeded row holds the values the corrections so far entered for it (scheduledAt's instant, duration, link as entered, status; opinion, notes, exercise outcome, and with reopen a draft with no submission time, without it the status and submission time it had), a deleted row and the feedback of a deleted session are gone, other rows are unchanged, and a correction of an id that does not exist is refused with 'Elemento non trovato' and writes nothing, as is one that would leave two sessions of a phase scheduled or in progress ('La fase ha già una sessione attiva').",
      authority: AUTHORITY,
      limits: "Values the admin form's schema accepts; feedback drafts created for a started session and the phase status are judged by the whole-turn oracle.",
    },
    check: checkValues,
    calibrations: [
      {
        name: "the first application's session written instead",
        law: LAW_VALUES,
        history: { constructed: "second application's session corrected" },
        corrupt: (trace) => editStep(trace, 0, (seen) => ({ ...seen, rows: { ...seen.rows, sessions: { ...seen.rows.sessions, s1: seen.rows.sessions.s3!, s3: seededSession("s3") } } })),
      },
      {
        name: "reopen keeps the submission time",
        law: LAW_VALUES,
        history: { constructed: "feedback reopened, then kept" },
        corrupt: (trace) => editStep(trace, 0, (seen) => ({ ...seen, rows: { ...seen.rows, feedback: { ...seen.rows.feedback, f4: { ...seen.rows.feedback.f4!, submitted: true } } } })),
      },
      {
        name: "second active session stored",
        law: LAW_VALUES,
        history: { constructed: "a held session put back while another is planned" },
        corrupt: (trace) => editStep(trace, 0, (seen) => ({ ...seen, accepted: true, error: undefined, rows: { ...seen.rows, sessions: { ...seen.rows.sessions, s1: { ...seen.rows.sessions.s1!, status: "scheduled" } } } })),
      },
      {
        name: "unknown id accepted",
        law: LAW_VALUES,
        history: { constructed: "ids that never existed" },
        corrupt: (trace) => editStep(trace, 1, (seen) => ({ ...seen, accepted: true, error: undefined })),
      },
    ],
  });

  oracleProperty({
    ...common,
    owns: [
      "lib/services/admin-corrections.ts#adminUpdateSession",
      "lib/services/admin-corrections.ts#adminDeleteSession",
      "lib/services/admin-corrections.ts#adminUpdateFeedback",
      "lib/services/admin-corrections.ts#adminDeleteFeedback",
    ],
    id: "admin-corrections/refs",
    law: {
      statement:
        "An accepted correction of a session or a feedback returns the ids of its target's application, candidate, position, session and phase, and a feedback correction also the feedback's own id.",
      authority: AUTHORITY,
      limits: "The cache refresh the actions make from these ids is not driven here.",
    },
    check: checkRefs,
    calibrations: [
      {
        name: "refs of the first application",
        law: LAW_REFS,
        history: { constructed: "second application's session corrected" },
        corrupt: (trace) => editStep(trace, 0, (seen) => ({ ...seen, refs: { ...(seen.refs as Refs), applicationId: "app1", candidateId: "c1", positionId: "pos1", applicationPhaseId: "ap1" } })),
      },
    ],
  });
});

describe("reads of admin-corrections", () => {
  oracleProperty({
    owns: [
      "lib/services/admin-corrections.ts#adminDeleteFeedback",
      "lib/services/admin-corrections.ts#adminDeleteSession",
      "lib/services/admin-corrections.ts#adminUpdateFeedback",
      "lib/services/admin-corrections.ts#adminUpdateSession",
    ],
    ...projectedReads({
      id: "admin-corrections/projected-reads",
      histories,
      resolve,
      driver,
      wholeRows: { "lib/services/history.ts#rowsOf": "records every column of the rows a correction can change, so undo can restore them" },
    }),
    check: checkProjectedReads,
  });
});
