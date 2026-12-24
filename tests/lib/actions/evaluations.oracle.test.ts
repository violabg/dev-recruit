/**
 * This oracle owns who may run the AI scoring of an exercise: the server
 * action that scores an answer, `evaluateExerciseAttemptAnswerAction`, down to
 * the service that asks the AI.
 *
 * ```ts
 * evaluateExerciseAttemptAnswerAction("att", "q1")     // → success, when the user is on the session's panel
 * evaluateExerciseAttemptAnswerAction("att", "q1")     // → refused, no AI call, nothing written, for anyone else
 * evaluateExerciseAttemptAnswerAction("missing", "q1") // → refused: "Esercizio non trovato"
 * ```
 *
 * Why is the position's responsible refused? Being responsible is not being
 * on the panel: the AI scoring belongs to the people who ran the session,
 * and the responsible joins them only as an interviewer. The check lives in
 * the service that calls the AI, so no caller can skip it. An administrator
 * is no exception: the AI's proposal is kept in the feedback of who asks for
 * it, and off the panel an administrator has none.
 *
 * The law, from decision 13 by Paolo Bernardini (GitHub violabg),
 * 2026-12-12 (next-steps/PERMISSIONS_DECISIONS.md: "AI evaluation available
 * to each" assigned interviewer), and of 2026-12-24 (an administrator off
 * the panel no longer scores): for every user and exercise attempt, the
 * scoring is accepted if and only if the user is on the panel of the
 * attempt's session; an attempt that does not exist is refused with "Esercizio
 * non trovato" whoever asks; a refused call writes nothing and calls no AI.
 *
 * How the oracle knows. Every case runs: five users (an admin on one
 * panel, an interviewer on both, one on none, a responsible on her panel, one
 * off it) × two positions × an existing or missing
 * attempt. The driver signs in the user, runs the real action on the
 * in-memory database (tests/mocks/memory-prisma.ts) with the AI call stubbed
 * and counted, and observes the action's result, the AI calls and whether
 * any row changed. The model reads who is on which panel from the seed.
 *
 * Limits: the score an accepted call returns is evaluation-results'; a
 * banned or unverified user is the access oracle's.
 */
import { oracleProperty, differs, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import { describe, vi } from "vitest";
import { memoryPrisma } from "../../mocks/memory-prisma";

vi.mock("@/lib/db", async () => ({
  db: (await import("../../mocks/memory-prisma")).memoryPrisma.db,
}));

/** The AI: one stub score, every call counted */
const ai = vi.hoisted(() => ({ calls: 0 }));
vi.mock("@/lib/services/ai/generate", () => ({
  generateStructured: async () => {
    ai.calls++;
    return { score: 7, strengths: ["chiaro"], weaknesses: [], evaluation: "Buono" };
  },
}));

import { evaluateExerciseAttemptAnswerAction } from "@/lib/actions/evaluations";
import { requireUser } from "@/lib/auth-server";
import { CONDUCTOR_MESSAGE } from "@/lib/services/access";

const AUTHORITY =
  'Decision 13 by Paolo Bernardini (GitHub violabg), 2026-12-12, next-steps/PERMISSIONS_DECISIONS.md: "AI evaluation available to each" assigned interviewer. Decision by Paolo Bernardini (GitHub violabg), 2026-12-24: an administrator off the panel does not run the AI scoring.';

const USERS = [
  { id: "ada", actor: "admin" },
  { id: "ivo", actor: "interviewer" },
  { id: "luca", actor: "interviewer" },
  { id: "olga", actor: "owner" },
  { id: "piero", actor: "owner" },
] as const;
/** Each position: its responsible and its session's panel */
const POSITIONS = [
  { id: "pos1", ownerId: "olga", panel: ["ivo", "olga", "ada"] },
  { id: "pos2", ownerId: "piero", panel: ["ivo"] },
] as const;

const NOT_ON_PANEL = "Non partecipi a questa sessione";

type History = { user: number; position: number; missing: boolean };

const histories: History[] = USERS.flatMap((_, user) =>
  POSITIONS.flatMap((__, position) => [false, true].map((missing) => ({ user, position, missing }))),
);

// ---------------------------------------------------------------- model

type Outcome = { success: boolean; error?: string; aiCalled: boolean; changed: boolean };
type Expected = { accepted: boolean; error?: string; states: string[] };

function model(history: History): Expected {
  const user = USERS[history.user]!;
  const position = POSITIONS[history.position]!;
  const onPanel = (position.panel as readonly string[]).includes(user.id);
  const states = [
    history.missing ? "missing attempt" : user.actor === "admin" ? (onPanel ? "admin on the panel" : "admin off the panel") : onPanel ? "on the panel" : "off the panel",
    ...(user.id === position.ownerId ? [onPanel ? "responsible on the panel" : "responsible off the panel"] : []),
  ];
  if (history.missing) return { accepted: false, error: "Esercizio non trovato", states };
  if (onPanel) return { accepted: true, states };
  return { accepted: false, error: user.actor === "admin" ? NOT_ON_PANEL : CONDUCTOR_MESSAGE, states };
}

// ---------------------------------------------------------------- driver

const at = (minute: number) => new Date(Date.UTC(2026, 11, 13, 9, minute));

/** Per position: an application in its technical phase and a completed session with an answered exercise */
function seed() {
  const rows = POSITIONS.map((p, i) => ({
    position: { id: p.id, title: `Posizione ${i + 1}`, ownerId: p.ownerId, engagementType: "internal", status: "open" },
    phase: { id: `p${i}`, positionId: p.id, name: "Tecnico", type: "technical", order: 1 },
    application: { id: `app${i}`, candidateId: "c1", positionId: p.id, stage: "in_phases", decision: null, createdAt: at(0) },
    applicationPhase: { id: `ap${i}`, applicationId: `app${i}`, positionPhaseId: `p${i}`, status: "awaiting_decision" },
    session: { id: `s${i}`, applicationPhaseId: `ap${i}`, status: "completed", scheduledAt: at(10), sequence: 0, createdAt: at(1) },
  }));
  memoryPrisma.load({
    user: USERS.map((u) => ({ id: u.id, name: u.id, actor: u.actor, role: u.actor === "admin" ? "admin" : "user", banned: false, emailVerified: true })),
    candidate: [{ id: "c1", firstName: "Carla", lastName: "Neri" }],
    position: rows.map((r) => r.position),
    positionPhase: rows.map((r) => r.phase),
    application: rows.map((r) => r.application),
    applicationPhase: rows.map((r) => r.applicationPhase),
    phaseSession: rows.map((r) => r.session),
    sessionInterviewer: POSITIONS.flatMap((p, i) => p.panel.map((userId) => ({ id: `si${i}-${userId}`, sessionId: `s${i}`, userId }))),
    sessionFeedback: POSITIONS.flatMap((p, i) => p.panel.map((userId) => ({ id: `f${i}-${userId}`, sessionId: `s${i}`, interviewerId: userId, status: "draft", exerciseScores: null, exerciseScore: null, exerciseProposals: null, createdAt: at(10) }))),
    exercise: [{ id: "ex1", title: "Esercizio", positionId: null, positionPhaseId: null, createdBy: "ada", createdAt: at(0) }],
    question: [{ id: "q1", type: "open_question", question: "Spiega una closure", keywords: [], options: [], isFavorite: false, archiveUrl: null }],
    exerciseQuestion: [{ id: "eq1", exerciseId: "ex1", questionId: "q1", order: 0 }],
    exerciseAttempt: POSITIONS.map((_, i) => ({ id: `att${i}`, phaseSessionId: `s${i}`, candidateId: "c1", exerciseId: "ex1", status: "completed", answers: { q1: "Una funzione con il suo scope" }, token: `tok${i}`, createdAt: at(11) })),
  });
}

async function driver(history: History, observe: (checkpoint: string, value: unknown) => void) {
  seed();
  ai.calls = 0;
  const user = USERS[history.user]!;
  vi.mocked(requireUser).mockResolvedValue({ id: user.id, role: user.actor === "admin" ? "admin" : "user", actor: user.actor } as never);
  const before = JSON.stringify(memoryPrisma.snapshot());
  const result: unknown = await evaluateExerciseAttemptAnswerAction(history.missing ? "att-missing" : `att${history.position}`, "q1");
  // An action that returns no result is recorded as a failure, never a crash of the driver
  const { success, error } = (typeof result === "object" && result !== null ? result : { success: false, error: "no result" }) as { success: boolean; error?: string };
  observe("call", {
    success: success === true,
    ...(success === true ? {} : { error }),
    aiCalled: ai.calls > 0,
    changed: JSON.stringify(memoryPrisma.snapshot()) !== before,
  } satisfies Outcome);
}

const LAW = "evaluation conductors";

/** An accepted call succeeds; a refused one carries the refusal, calls no AI and writes nothing */
function check(_history: History, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  const seen = trace.find((o) => o.checkpoint === "call")?.value as Outcome;
  const wanted = expected.accepted
    ? { success: true }
    : { success: false, error: expected.error, aiCalled: false, changed: false };
  const actual = expected.accepted ? { success: seen.success } : seen;
  return differs("call", LAW, actual, wanted) ?? pass;
}

const label = (h: History) =>
  `${USERS[h.user]!.id} on ${POSITIONS[h.position]!.id}${h.missing ? ", missing attempt" : ""}`;

const editCall = (trace: ReadonlyArray<Observation>, edit: (seen: Outcome) => Outcome) =>
  trace.map((o) => (o.checkpoint === "call" ? { ...o, value: edit(o.value as Outcome) } : o));

describe("who may run the AI scoring of an exercise", () => {
  oracleProperty({
    owns: [
      "lib/actions/evaluations.ts#evaluateExerciseAttemptAnswerAction",
      "lib/services/exercise-attempt-evaluation.ts#proposeAnswerScore",
    ],
    id: "evaluations/conductors",
    histories: {
      enumerated: histories,
      states: ["admin on the panel", "admin off the panel", "on the panel", "off the panel", "missing attempt", "responsible on the panel", "responsible off the panel"],
    },
    label,
    model,
    reached: (_history: History, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states,
    driver,
    law: {
      statement:
        "For every user and exercise attempt, scoring an answer with AI is accepted if and only if the user is on the panel of the attempt's session (the position's responsible and an administrator only when on the panel); a missing attempt is refused with 'Esercizio non trovato'; a refused call writes nothing and calls no AI.",
      authority: AUTHORITY,
      limits: "The score an accepted call returns is not judged; banned or unverified users are the access oracle's.",
    },
    check,
    calibrations: [
      {
        name: "the responsible scores off the panel",
        law: LAW,
        history: { enumerated: "piero on pos2" },
        corrupt: (trace) => editCall(trace, () => ({ success: true, aiCalled: true, changed: false })),
      },
      {
        name: "an administrator scores off the panel",
        law: LAW,
        history: { enumerated: "ada on pos2" },
        corrupt: (trace) => editCall(trace, () => ({ success: true, aiCalled: true, changed: true })),
      },
      {
        name: "a refusal after the AI ran",
        law: LAW,
        history: { enumerated: "luca on pos1" },
        corrupt: (trace) => editCall(trace, (seen) => ({ ...seen, aiCalled: true })),
      },
      {
        name: "a panel member refused",
        law: LAW,
        history: { enumerated: "ivo on pos2" },
        corrupt: () => [{ checkpoint: "call", value: { success: false, error: CONDUCTOR_MESSAGE, aiCalled: false, changed: false } }],
      },
    ],
  });
});
