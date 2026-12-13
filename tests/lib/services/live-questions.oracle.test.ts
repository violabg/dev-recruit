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
 * feedback gets it as its last item, an unchecked question, its earlier
 * items unchanged; refused, nothing changes.
 *
 * How the oracle knows. The model keeps the questions of each session and
 * the items of each feedback as plain lists; the driver runs the real
 * service on the in-memory database (tests/mocks/memory-prisma.ts) and reads
 * both back, ordered, after every step.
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
type Item = { text: string; source: string; kind: string; checked: boolean };
const SESSIONS = {
  s1: { status: "in_progress", panel: ["ivo", "luca", "bina"] as UserId[], questions: [{ text: "Parlami del progetto X", origin: "cv" }, { text: "Perché hai lasciato Y?", origin: "manual" }] },
  s2: { status: "scheduled", panel: ["ivo"] as UserId[], questions: [{ text: "Domanda preparata", origin: "manual" }] },
  s3: { status: "completed", panel: ["luca"] as UserId[], questions: [] as Question[] },
  s4: { status: "in_progress", panel: ["luca", "ada"] as UserId[], questions: [] as Question[] },
};
type SessionId = keyof typeof SESSIONS;
const SESSION_IDS = Object.keys(SESSIONS) as SessionId[];
const CHECKLIST: Item = { text: "Verifica disponibilità", source: "phase", kind: "checklist", checked: true };
/** Feedback drafts exist for the sessions that started */
const started = (id: SessionId) => SESSIONS[id].status !== "scheduled";
const seededItems = (id: SessionId): Item[] => [CHECKLIST, ...SESSIONS[id].questions.map((q) => ({ text: q.text, source: "session", kind: "question", checked: false }))];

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
    enters: ["question added", "second question added", "text trimmed", "added by an admin on the panel", "same text as a prepared question"],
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

type Tables = { questions: Record<string, Question[]>; items: Record<string, Item[]> };
type StepExpected = { accepted: boolean; error?: string; tables: Tables };
type Expected = { steps: StepExpected[]; states: string[] };

const feedbackId = (session: SessionId, user: UserId) => `${session}-${user}`;
const FEEDBACK_IDS = SESSION_IDS.filter(started).flatMap((id) => SESSIONS[id].panel.map((u) => feedbackId(id, u)));

function model(plan: Plan): Expected {
  const tables: Tables = {
    questions: Object.fromEntries(SESSION_IDS.map((id) => [id, structuredClone(SESSIONS[id].questions)])),
    items: Object.fromEntries(SESSION_IDS.filter(started).flatMap((id) => SESSIONS[id].panel.map((u) => [feedbackId(id, u), seededItems(id)]))),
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
      for (const u of session.panel) tables.items[feedbackId(id, u)]!.push({ text, source: "session", kind: "question", checked: false });
      states.add("question added");
    }
    steps.push({ accepted: !error, ...(error ? { error } : {}), tables: structuredClone(tables) });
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
      seededItems(id.split("-")[0] as SessionId).map((item, order) => ({ id: `${id}-i${order}`, feedbackId: id, sourceItemId: `src-${order}`, order: order * 3, note: null, ...item })),
    ),
  });
}

function readTables(): Tables {
  const db = memoryPrisma.snapshot();
  const byOrder = (a: Record<string, unknown>, b: Record<string, unknown>) => (a.order as number) - (b.order as number);
  return {
    questions: Object.fromEntries(
      SESSION_IDS.map((id) => [id, (db.sessionPreparationItem ?? []).filter((q) => q.sessionId === id).sort(byOrder).map((q) => ({ text: q.text as string, origin: q.origin as string }))]),
    ),
    items: Object.fromEntries(
      FEEDBACK_IDS.map((id) => [
        id,
        (db.sessionFeedbackItem ?? []).filter((i) => i.feedbackId === id).sort(byOrder).map((i) => ({ text: i.text as string, source: i.source as string, kind: i.kind as string, checked: i.checked as boolean })),
      ]),
    ),
  };
}

type StepObserved = { accepted: boolean; error?: string; crash?: boolean; tables: Tables };

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  seed();
  for (const [i, c] of plan.commands.entries()) {
    let outcome: Omit<StepObserved, "tables">;
    try {
      await addLiveSessionQuestion({ userId: c.actor, role: USERS[c.actor].actor === "admin" ? "admin" : "user" }, { sessionId: c.sessionId, text: c.text });
      outcome = { accepted: true };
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
      differs(`${o.checkpoint} feedback items`, LAW, seen.tables.items, want.tables.items);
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
        "For every question added during a session: accepted only from an enabled member of its panel, while it is in progress, with some text; then it is the session's last question, trimmed, origin 'live', earlier questions unchanged, and the last item, an unchecked question, of every panel member's feedback, earlier items unchanged; refused, nothing changes.",
      authority: AUTHORITY,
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

describe("reads of live-questions", () => {
  oracleProperty({
    owns: [
      "lib/services/sessions.ts#addLiveSessionQuestion",
    ],
    ...projectedReads({ id: "live-questions/projected-reads", histories, resolve, driver }),
    check: checkProjectedReads,
  });
});
