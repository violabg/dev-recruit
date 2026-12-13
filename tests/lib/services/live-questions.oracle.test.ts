/**
 * This oracle owns the questions a panel member adds while a session is in
 * progress. It owns `addLiveSessionQuestion` of lib/services/sessions.ts.
 *
 * ```ts
 * addLiveSessionQuestion(ivo, { sessionId: "s1", text: " Hai usato Docker? " })
 * // → s1's last question "Hai usato Docker?", origin live; the last item of Ivo's and Luca's feedback
 * addLiveSessionQuestion(olga, { sessionId: "s1", text: "…" }) // → refused: Olga is not on the panel
 * addLiveSessionQuestion(ivo, { sessionId: "s2", text: "…" })  // → refused: s2 has not started
 * ```
 *
 * The law, from decision 6 by Paolo Bernardini (GitHub violabg),
 * 2026-12-12 (next-steps/PERMISSIONS_DECISIONS.md): "During the session,
 * assigned interviewers may add manual questions, shared with the whole
 * panel; prepared questions stay unchanged. No AI during the session." For
 * every question added: it is accepted only from an enabled member of the
 * session's panel, while the session is in progress, with some text; then it
 * is the session's last question, trimmed, with origin "live", every earlier
 * question keeps its text, origin and place, and every panel member's
 * feedback gets it as its last item, an unchecked question that points at
 * the new question, its earlier items unchanged; refused, nothing changes.
 * Decision by Paolo Bernardini (GitHub violabg), 2026-12-13: the live
 * question goes after every existing question and item, by an order no
 * earlier one holds, and its feedback items keep the question they came from;
 * an accepted question returns the refs of its session as stored.
 *
 * How the oracle knows. The model keeps the questions of each session and
 * the items of each feedback as plain lists; the driver runs the real
 * service on the in-memory database (tests/mocks/memory-prisma.ts) and reads
 * both back, ordered, after every step, with the place of the question each
 * item points at and whether every list's orders are distinct. The seeded
 * orders have gaps, and one feedback starts empty, as a phase with no
 * checklist leaves it.
 *
 * Limits: the questions prepared before the start are judged by the access
 * and whole-turn oracles; the live view's refresh is not driven.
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

import { CONDUCTOR_MESSAGE } from "@/lib/services/access";
import { EMPTY_QUESTION_MESSAGE, LIVE_QUESTION_STATUS_MESSAGE, addLiveSessionQuestion } from "@/lib/services/sessions";
import { UserError } from "@/lib/services/user-error";

const AUTHORITY =
  'Decision 6 by Paolo Bernardini (GitHub violabg), 2026-12-12, next-steps/PERMISSIONS_DECISIONS.md: "During the session, assigned interviewers may add manual questions, shared with the whole panel; prepared questions stay unchanged. No AI during the session."';

const SESSION_EXPIRED = "Sessione scaduta. Accedi di nuovo per continuare.";
const NOT_ON_PANEL = "Non partecipi a questa sessione";
const NOT_FOUND = "Sessione non trovata";

const USERS = {
  ivo: { actor: "interviewer", banned: false },
  luca: { actor: "interviewer", banned: false },
  olga: { actor: "owner", banned: false },
  ada: { actor: "admin", banned: false },
  bina: { actor: "interviewer", banned: true },
} as const;
type UserId = keyof typeof USERS;
const ACTORS = Object.keys(USERS) as UserId[];

type Question = { text: string; origin: string };
/** `from` is the place, among its session's questions, of the question an item copies */
type Item = { text: string; source: string; kind: string; checked: boolean; from: number | null };
const SESSIONS = {
  s1: { status: "in_progress", panel: ["ivo", "luca", "bina"] as UserId[], questions: [{ text: "Parlami del progetto X", origin: "cv" }, { text: "Perché hai lasciato Y?", origin: "manual" }] },
  s2: { status: "scheduled", panel: ["ivo"] as UserId[], questions: [{ text: "Domanda preparata", origin: "manual" }] },
  s3: { status: "completed", panel: ["luca"] as UserId[], questions: [] as Question[] },
  s4: { status: "in_progress", panel: ["luca", "ada"] as UserId[], questions: [] as Question[] },
};
type SessionId = keyof typeof SESSIONS;
const SESSION_IDS = Object.keys(SESSIONS) as SessionId[];
const CHECKLIST: Item = { text: "Verifica disponibilità", source: "phase", kind: "checklist", checked: true, from: null };
/** Feedback drafts exist for the sessions that started */
const started = (id: SessionId) => SESSIONS[id].status !== "scheduled";
/** s4's feedback was drafted with no item at all: the live question is its first */
const seededItems = (id: SessionId): Item[] =>
  id === "s4" ? [] : [CHECKLIST, ...SESSIONS[id].questions.map((q, i) => ({ text: q.text, source: "session", kind: "question", checked: false, from: i }))];

const TEXTS = ["Hai usato Docker?", "   ", "  Parlami del team  ", "Perché hai lasciato Y?"];

type Step = { actor: number; session: number; text: number };
type History = { steps: Step[] };
type Command = { actor: UserId; sessionId: string; text: string };
type Plan = { history: History; commands: Command[] };

const resolve = (history: History): Plan => ({
  history,
  commands: history.steps.map((s) => ({ actor: ACTORS[s.actor]!, sessionId: SESSION_IDS[s.session] ?? "missing", text: TEXTS[s.text]! })),
});

const st = (actor: UserId, session: number, text: number): Step => ({ actor: ACTORS.indexOf(actor), session, text });
const constructed = [
  {
    name: "questions added by the panel",
    enters: ["question added", "second question added", "text trimmed", "added by an admin on the panel", "same text as a prepared question", "first item of an empty feedback"],
    build: (): History => ({ steps: [st("ivo", 0, 0), st("luca", 0, 2), st("ada", 3, 0), st("ivo", 0, 3)] }),
  },
  {
    name: "questions refused",
    enters: ["refused: not on the panel", "refused: admin not on the panel", "refused: not in progress", "refused: empty", "refused: disabled user", "refused: unknown session"],
    build: (): History => ({ steps: [st("olga", 0, 0), st("ada", 0, 0), st("ivo", 1, 0), st("luca", 2, 0), st("ivo", 0, 1), st("bina", 0, 0), st("ivo", 4, 0)] }),
  },
];

const histories = {
  arbitrary: fc.record({
    steps: fc.array(fc.record({ actor: fc.nat(ACTORS.length - 1), session: fc.nat(SESSION_IDS.length), text: fc.nat(TEXTS.length - 1) }), { minLength: 1, maxLength: 8 }),
  }),
  states: [...new Set(constructed.flatMap((c) => c.enters))],
  runs: 80,
  fixedSeeds: [20261213],
  constructed,
};

// ---------------------------------------------------------------- model

/** `ordered`: every list's orders are distinct numbers, so its last item is unambiguous */
type Tables = { questions: Record<string, Question[]>; items: Record<string, Item[]>; ordered: boolean };
type Refs = { applicationId: string; candidateId: string; positionId: string; sessionId: string; applicationPhaseId: string };
type StepExpected = { accepted: boolean; error?: string; result?: Refs; tables: Tables };
type Expected = { steps: StepExpected[]; states: string[] };

const feedbackId = (session: SessionId, user: UserId) => `${session}-${user}`;
const FEEDBACK_IDS = SESSION_IDS.filter(started).flatMap((id) => SESSIONS[id].panel.map((u) => feedbackId(id, u)));

function model(plan: Plan): Expected {
  const tables: Tables = {
    questions: Object.fromEntries(SESSION_IDS.map((id) => [id, structuredClone(SESSIONS[id].questions)])),
    items: Object.fromEntries(SESSION_IDS.filter(started).flatMap((id) => SESSIONS[id].panel.map((u) => [feedbackId(id, u), seededItems(id)]))),
    ordered: true,
  };
  const states = new Set<string>();
  const steps: StepExpected[] = [];
  for (const c of plan.commands) {
    const session = SESSIONS[c.sessionId as SessionId];
    const user = USERS[c.actor];
    let error: string | undefined;
    if (!session) [error] = [NOT_FOUND, states.add("refused: unknown session")];
    else if (user.banned) [error] = [SESSION_EXPIRED, states.add("refused: disabled user")];
    else if (!session.panel.includes(c.actor)) {
      error = user.actor === "admin" ? NOT_ON_PANEL : CONDUCTOR_MESSAGE;
      states.add(user.actor === "admin" ? "refused: admin not on the panel" : "refused: not on the panel");
    } else if (session.status !== "in_progress") [error] = [LIVE_QUESTION_STATUS_MESSAGE, states.add("refused: not in progress")];
    else if (!c.text.trim()) [error] = [EMPTY_QUESTION_MESSAGE, states.add("refused: empty")];
    else {
      const id = c.sessionId as SessionId;
      const text = c.text.trim();
      if (text !== c.text) states.add("text trimmed");
      if (tables.questions[id]!.some((q) => q.origin === "live")) states.add("second question added");
      if (tables.questions[id]!.some((q) => q.text === text)) states.add("same text as a prepared question");
      if (user.actor === "admin") states.add("added by an admin on the panel");
      tables.questions[id]!.push({ text, origin: "live" });
      const from = tables.questions[id]!.length - 1;
      if (session.panel.some((u) => tables.items[feedbackId(id, u)]!.length === 0)) states.add("first item of an empty feedback");
      for (const u of session.panel) tables.items[feedbackId(id, u)]!.push({ text, source: "session", kind: "question", checked: false, from });
      states.add("question added");
    }
    // Every session here belongs to app1's phase ap1
    const result: Refs = { applicationId: "app1", candidateId: "c1", positionId: "pos1", sessionId: c.sessionId, applicationPhaseId: "ap1" };
    steps.push({ accepted: !error, ...(error ? { error } : { result }), tables: structuredClone(tables) });
  }
  return { steps, states: [...states] };
}

// ---------------------------------------------------------------- driver

function seed() {
  memoryPrisma.load({
    user: ACTORS.map((id) => ({ id, name: id, actor: USERS[id].actor, banned: USERS[id].banned, emailVerified: true })),
    candidate: [{ id: "c1", firstName: "Carla", lastName: "Neri" }],
    position: [{ id: "pos1", title: "Dev", ownerId: "olga", engagementType: "internal", status: "open" }],
    positionPhase: [{ id: "p1", positionId: "pos1", name: "Tecnico", type: "technical", order: 1 }],
    application: [{ id: "app1", candidateId: "c1", positionId: "pos1", stage: "in_phases", decision: null, createdAt: new Date(0) }],
    applicationPhase: [{ id: "ap1", applicationId: "app1", positionPhaseId: "p1", status: "session_planned" }],
    phaseSession: SESSION_IDS.map((id, i) => ({ id, applicationPhaseId: "ap1", status: SESSIONS[id].status, scheduledAt: new Date(i), durationMinutes: 60, meetingUrl: null, sequence: 0, startedAt: null, endedAt: null, createdAt: new Date(0) })),
    sessionInterviewer: SESSION_IDS.flatMap((id) => SESSIONS[id].panel.map((userId) => ({ id: `si-${id}-${userId}`, sessionId: id, userId }))),
    // Orders with gaps, as edits before the start leave them
    sessionPreparationItem: SESSION_IDS.flatMap((id) => SESSIONS[id].questions.map((q, order) => ({ id: `q-${id}-${order}`, sessionId: id, text: q.text, origin: q.origin, sourceRef: null, order: order * 2 }))),
    sessionFeedback: FEEDBACK_IDS.map((id) => ({ id, sessionId: id.split("-")[0], interviewerId: id.split("-")[1], status: "draft", notes: null, exerciseOutcome: null, practicalInfo: null, submittedAt: null, createdAt: new Date(0) })),
    sessionFeedbackItem: FEEDBACK_IDS.flatMap((id) =>
      seededItems(id.split("-")[0] as SessionId).map(({ from, ...item }, order) => ({
        id: `${id}-i${order}`,
        feedbackId: id,
        sourceItemId: from === null ? "checklist-1" : `q-${id.split("-")[0]}-${from}`,
        order: order * 3,
        note: null,
        ...item,
      })),
    ),
  });
}

function readTables(): Tables {
  const db = memoryPrisma.snapshot();
  const byOrder = (a: Record<string, unknown>, b: Record<string, unknown>) => (a.order as number) - (b.order as number);
  const questionRows = Object.fromEntries(SESSION_IDS.map((id) => [id, (db.sessionPreparationItem ?? []).filter((q) => q.sessionId === id).sort(byOrder)]));
  const itemRows = Object.fromEntries(FEEDBACK_IDS.map((id) => [id, (db.sessionFeedbackItem ?? []).filter((i) => i.feedbackId === id).sort(byOrder)]));
  const distinct = (rows: Array<Record<string, unknown>>) => rows.every((row, i) => typeof row.order === "number" && (i === 0 || (row.order as number) > (rows[i - 1]!.order as number)));
  return {
    questions: Object.fromEntries(SESSION_IDS.map((id) => [id, questionRows[id]!.map((q) => ({ text: q.text as string, origin: q.origin as string }))])),
    items: Object.fromEntries(
      FEEDBACK_IDS.map((id) => {
        const questions = questionRows[id.split("-")[0]!]!;
        return [
          id,
          itemRows[id]!.map((i) => {
            const from = questions.findIndex((q) => q.id === i.sourceItemId);
            return { text: i.text as string, source: i.source as string, kind: i.kind as string, checked: i.checked as boolean, from: from < 0 ? null : from };
          }),
        ];
      }),
    ),
    ordered: [...Object.values(questionRows), ...Object.values(itemRows)].every(distinct),
  };
}

type StepObserved = { accepted: boolean; error?: string; crash?: boolean; result?: unknown; tables: Tables };

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  seed();
  for (const [i, c] of plan.commands.entries()) {
    let outcome: Omit<StepObserved, "tables">;
    try {
      const result = await addLiveSessionQuestion({ userId: c.actor, role: USERS[c.actor].actor === "admin" ? "admin" : "user" }, { sessionId: c.sessionId, text: c.text });
      outcome = { accepted: true, result };
    } catch (error) {
      outcome = { accepted: false, error: String((error as Error).message ?? error), crash: !(error instanceof UserError) };
    }
    observe(`step ${i}`, { ...outcome, tables: readTables() });
  }
}

const LAW = "live questions";
function check(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  for (const o of trace) {
    const index = Number(o.checkpoint.slice(5));
    const seen = o.value as StepObserved;
    const want = expected.steps[index]!;
    if (seen.crash) return violation(o.checkpoint, `crashed: ${seen.error}`, LAW);
    const verdict =
      differs(`${o.checkpoint} accepted`, LAW, seen.accepted, want.accepted) ??
      differs(`${o.checkpoint} error`, LAW, seen.error, want.error) ??
      differs(`${o.checkpoint} questions`, LAW, seen.tables.questions, want.tables.questions) ??
      differs(`${o.checkpoint} feedback items`, LAW, seen.tables.items, want.tables.items) ??
      differs(`${o.checkpoint} orders distinct`, LAW, seen.tables.ordered, want.tables.ordered);
    if (verdict) return verdict;
  }
  return pass;
}

const editStep = (trace: ReadonlyArray<Observation>, index: number, edit: (seen: StepObserved) => StepObserved) =>
  trace.map((o) => (o.checkpoint === `step ${index}` ? { ...o, value: edit(structuredClone(o.value) as StepObserved) } : o));

describe("questions added during a session", () => {
  oracleProperty({
    owns: ["lib/services/sessions.ts#addLiveSessionQuestion"],
    id: "live-questions/add",
    histories,
    resolve,
    model,
    reached: (_plan: Plan, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states,
    driver,
    law: {
      statement:
        "For every question added during a session: accepted only from an enabled member of its panel, while it is in progress, with some text; then it is the session's last question, trimmed, origin 'live', earlier questions unchanged, and the last item, an unchecked question pointing at the new question, of every panel member's feedback, earlier items unchanged, every order distinct; refused, nothing changes.",
      authority: `${AUTHORITY}. Decision by Paolo Bernardini (GitHub violabg), 2026-12-13: the live question goes after the existing ones and its items keep the question they came from.`,
      limits: "Questions prepared before the start are judged by the access and whole-turn oracles.",
    },
    check,
    calibrations: [
      {
        name: "only the author's feedback gets it",
        law: LAW,
        history: { constructed: "questions added by the panel" },
        corrupt: (trace) => editStep(trace, 0, (seen) => ({ ...seen, tables: { ...seen.tables, items: { ...seen.tables.items, "s1-luca": seededItems("s1") } } })),
      },
      {
        name: "the owner not on the panel adds",
        law: LAW,
        history: { constructed: "questions refused" },
        corrupt: (trace) => editStep(trace, 0, (seen) => ({ ...seen, accepted: true, error: undefined })),
      },
    ],
  });
});

const REFS_LAW = "session refs";
function checkRefs(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  for (const o of trace) {
    const seen = o.value as StepObserved;
    const want = expected.steps[Number(o.checkpoint.slice(5))]!;
    if (seen.crash) return violation(o.checkpoint, `crashed: ${seen.error}`, REFS_LAW);
    const verdict =
      differs(`${o.checkpoint} accepted`, REFS_LAW, seen.accepted, want.accepted) ?? (want.accepted ? differs(`${o.checkpoint} result`, REFS_LAW, seen.result, want.result) : undefined);
    if (verdict) return verdict;
  }
  return pass;
}

describe("what adding a live question returns", () => {
  oracleProperty({
    owns: ["lib/services/sessions.ts#addLiveSessionQuestion"],
    id: "live-questions/refs",
    histories,
    resolve,
    model,
    reached: (_plan: Plan, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states,
    driver,
    law: {
      statement: "For every live question accepted, the result names the session, its application, phase, candidate and position as stored.",
      authority: "Decision by Paolo Bernardini (GitHub violabg), 2026-12-13: every accepted session command returns the refs of its session as stored.",
      limits: "Every session of these histories belongs to one application.",
    },
    check: checkRefs,
    calibrations: [
      {
        name: "a result naming no session",
        law: REFS_LAW,
        history: { constructed: "questions added by the panel" },
        corrupt: (trace) => editStep(trace, 0, (seen) => ({ ...seen, result: { ...(seen.result as Refs), sessionId: undefined } })),
      },
    ],
  });
});

describe("reads of live-questions", () => {
  oracleProperty({
    owns: [
      "lib/services/sessions.ts#addLiveSessionQuestion",
    ],
    ...projectedReads({ id: "live-questions/projected-reads", histories, resolve, driver }),
    check: checkProjectedReads,
  });
});
