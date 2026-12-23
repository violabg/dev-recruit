/**
 * This oracle owns the panel's own work on a session: opening the
 * candidate's exercise (`openSessionExercise`), the feedback drafts a start
 * gives each panel member (`createFeedbackDrafts`), and submitting a
 * feedback (`submitFeedback`), checked on the attempts and feedback stored
 * after every step and on what each command returns.
 *
 * ```ts
 * openSessionExercise(ivo, { sessionId: "sA" }) // → { exerciseAttemptId, token, created: true }: a pending attempt of sA's exercise
 * openSessionExercise(luca, { sessionId: "sA" }) // → the same attempt and token, created: false
 * openSessionExercise(olga, { sessionId: "sA" }) // → refused: Olga is not on the panel
 * startSession(ada, { sessionId: "sC" }) // → Nina gets a draft: the phase's items, then the session's questions; Luca's own draft stays as it was
 * submitFeedback(ivo, { sessionId: "sA", opinion: "yes", exerciseOutcome: "positive", items }) // → { …refs, feedbackId, phaseStatus: "session_planned" }: Luca still owes his
 * submitFeedback(nina, { sessionId: "sD", opinion: "yes", items: [] }) // → refused: the session has an exercise attempt, so the outcome is required
 * ```
 *
 * Why does sD require an outcome when its phase has no exercise? The
 * exercise was detached from the phase after the candidate got an attempt:
 * the attempt still exists, so the panel still judges it. Asking only the
 * phase loses the outcome of every attempt made before a detach.
 *
 * Three parts decide it. The attempt: one per session, made by the first
 * open while the session is live and reused by everyone after, with the
 * same token. The draft: one per panel member, a snapshot of the phase
 * preparation's items in their order and then the session's personalized
 * questions in theirs, made when the session starts, never replacing a
 * draft the member already has. The submission: the author's own draft
 * becomes sent, once.
 *
 * The laws, decision by Paolo Bernardini (GitHub violabg), 2026-12-13.
 * Open exercise: for every live session, only its panel or an admin opens
 * the exercise; the first open creates a pending attempt of the phase's
 * exercise for the session's candidate, every later open returns that
 * attempt and its token; a session not in progress or a phase without an
 * exercise is refused. Drafts: each panel member gets one draft with the
 * phase items and then the personalized items, each in its order. Submit:
 * submission requires the author's started draft, not yet sent, on a
 * completed session, the author's opinion on going on with the candidate
 * (yes, unsure or no), and an outcome when the phase has an exercise or the
 * session an attempt; it stores the opinion, notes and outcome sent (none when not
 * sent), the time, and the ticks and notes of the author's own items only,
 * and returns the application, candidate, position, session, phase,
 * feedback and the phase's status after it. A refused command changes
 * nothing.
 *
 * How the oracle knows. The model holds four sessions as plain records: sA
 * with an exercise, preparation items and questions stored out of order;
 * sB with neither; sC with an attempt and a draft Luca already has; sD
 * whose exercise was detached, its attempt kept. It replays the commands
 * and predicts each outcome, result, attempt and draft. Where two refusals
 * apply, either message is allowed. The driver runs the real services on
 * the in-memory database (tests/mocks/memory-prisma.ts), one clock minute
 * per step, and reads every attempt and feedback back after each step;
 * ids and tokens are named by what they belong to, and item orders are
 * checked to be increasing numbers, since the order column is what keeps
 * them in order.
 *
 * Limits: who may start or complete a session and what that stores are the
 * session-records and access oracles' laws; here they only move sessions
 * along. The practical information a feedback carries is the practical
 * import oracle's. Saving a draft is not driven.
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

import { completeSession, startSession } from "@/lib/services/sessions";
import { openSessionExercise } from "@/lib/services/session-exercises";
import { submitFeedback } from "@/lib/services/session-feedback";
import { UserError } from "@/lib/services/user-error";

const AUTHORITY =
  "Decision by Paolo Bernardini (GitHub violabg), 2026-12-13: for every live session, only its panel or an admin opens the exercise, reusing one attempt and token; each panel member gets one draft with ordered phase and personalized items; submission requires a completed session and an outcome when there is an exercise, updates only the author's items, and returns all references and phase status. Decision by Paolo Bernardini (GitHub violabg), 2026-12-23: every submission also states whether the interviewer would go on with the candidate (yes, unsure, no)";

const CONDUCTOR = "Solo gli intervistatori della sessione o un amministratore possono farlo";
const STATE = "Operazione non consentita nello stato attuale della sessione";
const NOT_LIVE = "L'esercizio si apre solo durante la sessione";
const NO_EXERCISE = "La fase non ha un esercizio";
const NOT_PANEL = "Non partecipi a questa sessione";
const NOT_STARTED = "La sessione non è ancora iniziata";
const ALREADY_SENT = "I riscontri sono già stati inviati";
const NOT_COMPLETED = "Puoi inviare i riscontri solo a sessione conclusa";
const OUTCOME = "Indica l'esito dell'esercizio";
const OPINION = "Indica se andresti avanti con questa persona";

// ---------------------------------------------------------------- the seed

const ACTORS = ["ada", "ivo", "luca", "nina", "olga"] as const;
const ADMIN = "ada";

type Item = { source: string; sourceItemId: string; kind: string; text: string };
type SeedSession = {
  id: string;
  applicationId: string;
  candidateId: string;
  positionId: string;
  applicationPhaseId: string;
  positionPhaseId: string;
  panel: string[];
  /** The exercise of the phase, if any */
  exercise: string | null;
  /** The phase preparation's items and the session's questions, in their order */
  phaseItems: Array<{ id: string; kind: string; text: string; order: number }>;
  questions: Array<{ id: string; text: string; order: number }>;
  attempt: { id: string; status: string; exerciseId: string; token: string } | null;
  drafts: Array<{ id: string; interviewer: string; notes: string; items: Array<Item & { id: string; checked: boolean }> }>;
};

/** Items and questions listed out of order, so a read that forgets the order shows it */
const SESSIONS: SeedSession[] = [
  {
    id: "sA",
    applicationId: "appA",
    candidateId: "cA",
    positionId: "posX",
    applicationPhaseId: "apA",
    positionPhaseId: "ppX",
    panel: ["ivo", "luca"],
    exercise: "exX",
    phaseItems: [
      { id: "pi2", kind: "checklist", text: "Verifica i test", order: 1 },
      { id: "pi1", kind: "question", text: "Come gestisci gli errori?", order: 0 },
    ],
    questions: [
      { id: "qa2", text: "Parlami del progetto", order: 1 },
      { id: "qa1", text: "Perché hai cambiato lavoro?", order: 0 },
    ],
    attempt: null,
    drafts: [],
  },
  {
    id: "sB",
    applicationId: "appB",
    candidateId: "cB",
    positionId: "posY",
    applicationPhaseId: "apB",
    positionPhaseId: "ppY",
    panel: ["ivo"],
    exercise: null,
    phaseItems: [],
    questions: [],
    attempt: null,
    drafts: [],
  },
  {
    id: "sC",
    applicationId: "appC",
    candidateId: "cC",
    positionId: "posX",
    applicationPhaseId: "apC",
    positionPhaseId: "ppX",
    panel: ["luca", "nina"],
    exercise: "exX",
    phaseItems: [
      { id: "pi2", kind: "checklist", text: "Verifica i test", order: 1 },
      { id: "pi1", kind: "question", text: "Come gestisci gli errori?", order: 0 },
    ],
    questions: [{ id: "qc1", text: "Raccontami il refactoring", order: 0 }],
    attempt: { id: "atC", status: "in_progress", exerciseId: "exX", token: "tok-C" },
    drafts: [
      {
        id: "fbC-luca",
        interviewer: "luca",
        notes: "Appunti",
        items: [{ id: "fiC1", source: "phase", sourceItemId: "pi-old", kind: "checklist", text: "Vecchio punto", checked: true }],
      },
    ],
  },
  {
    id: "sD",
    applicationId: "appD",
    candidateId: "cD",
    positionId: "posZ",
    applicationPhaseId: "apD",
    positionPhaseId: "ppZ",
    panel: ["nina"],
    exercise: null,
    phaseItems: [],
    questions: [],
    attempt: { id: "atD", status: "pending", exerciseId: "exDet", token: "tok-D" },
    drafts: [],
  },
];

// ---------------------------------------------------------------- histories

const OPS = ["start", "complete", "open", "submit"] as const;
type Op = (typeof OPS)[number];
const OUTCOMES = [undefined, "positive", "not_taken"] as const;
/** The first is the common case, so a step says when the opinion is missing */
const OPINIONS = ["yes", "unsure", "no", undefined] as const;
const NOTES = [undefined, "Bene"] as const;
/** Which item a submission ticks: one of the author's, one of another panel member's, or an id that does not exist */
const TARGETS = ["own", "other", "unknown"] as const;

type Step = { op: number; session: number; who: number; opinion: number; outcome: number; notes: number; target: number; index: number; checked: boolean };
type History = { steps: Step[] };
type Command = {
  op: Op;
  session: string;
  who: string;
  opinion: (typeof OPINIONS)[number];
  outcome: (typeof OUTCOMES)[number];
  notes: (typeof NOTES)[number];
  target: (typeof TARGETS)[number];
  index: number;
  checked: boolean;
};
type Plan = { history: History; commands: Command[] };

const stepArbitrary = fc.record({
  op: fc.nat(OPS.length - 1),
  session: fc.nat(SESSIONS.length - 1),
  who: fc.nat(ACTORS.length - 1),
  opinion: fc.nat(OPINIONS.length - 1),
  outcome: fc.nat(OUTCOMES.length - 1),
  notes: fc.nat(NOTES.length - 1),
  target: fc.nat(TARGETS.length - 1),
  index: fc.nat(3),
  checked: fc.boolean(),
});

const resolve = (history: History): Plan => ({
  history,
  commands: history.steps.map((step) => ({
    op: OPS[step.op]!,
    session: SESSIONS[step.session]!.id,
    who: ACTORS[step.who]!,
    opinion: OPINIONS[step.opinion],
    outcome: OUTCOMES[step.outcome],
    notes: NOTES[step.notes],
    target: TARGETS[step.target]!,
    index: step.index,
    checked: step.checked,
  })),
});

/** A step by name, for the constructed histories */
const s = (op: Op, session: string, who: string, options: Partial<Omit<Step, "op" | "session" | "who">> = {}): Step => ({
  op: OPS.indexOf(op),
  session: SESSIONS.findIndex((x) => x.id === session),
  who: ACTORS.indexOf(who as (typeof ACTORS)[number]),
  opinion: 0,
  outcome: 0,
  notes: 0,
  target: 0,
  index: 0,
  checked: true,
  ...options,
});
const POSITIVE = { outcome: 1 };

const constructed = [
  {
    name: "a panel's interview",
    enters: ["drafts created at start", "attempt created", "attempt reused", "own item ticked", "panel partly in", "panel complete", "submit refused: already sent"],
    build: (): History => ({
      steps: [
        s("start", "sA", "ivo"),
        s("open", "sA", "ivo"),
        s("open", "sA", "luca"),
        s("complete", "sA", "ivo"),
        s("submit", "sA", "ivo", { ...POSITIVE, notes: 1, index: 1 }),
        s("submit", "sA", "luca", { opinion: 1, outcome: 2, index: 3, checked: false }),
        s("submit", "sA", "ivo", POSITIVE),
      ],
    }),
  },
  {
    name: "refusals",
    enters: [
      "open refused: session not live",
      "open refused: not on the panel",
      "open refused: no exercise",
      "submit refused: not on the panel",
      "submit refused: not started",
      "submit refused: session not completed",
      "submit refused: opinion missing",
      "submitted without an exercise",
    ],
    build: (): History => ({
      steps: [
        s("open", "sA", "ivo"),
        s("start", "sA", "ivo"),
        s("open", "sA", "olga"),
        s("submit", "sB", "ivo"),
        s("start", "sB", "ivo"),
        s("open", "sB", "ivo"),
        s("submit", "sB", "nina"),
        s("submit", "sB", "ivo"),
        s("complete", "sB", "ivo"),
        s("submit", "sB", "ivo", { opinion: 3, notes: 1 }),
        s("submit", "sB", "ivo", { opinion: 2, notes: 1 }),
      ],
    }),
  },
  {
    name: "a draft from before",
    enters: ["existing draft kept", "drafts created at start", "attempt reused", "item of another member ticked", "unknown item ticked"],
    build: (): History => ({
      steps: [
        s("start", "sC", "luca"),
        s("open", "sC", "ada"),
        s("complete", "sC", "ada"),
        // Luca's item is ticked in the seed: Nina's untick must not reach it
        s("submit", "sC", "nina", { ...POSITIVE, target: 1, checked: false }),
        s("submit", "sC", "luca", { ...POSITIVE, target: 2, checked: false }),
      ],
    }),
  },
  {
    name: "a detached exercise",
    enters: ["open refused: no exercise", "submit refused: outcome missing", "outcome required by an attempt alone"],
    build: (): History => ({
      steps: [s("start", "sD", "nina"), s("open", "sD", "nina"), s("complete", "sD", "nina"), s("submit", "sD", "nina"), s("submit", "sD", "nina", POSITIVE)],
    }),
  },
  {
    // sA has an exercise and no attempt yet: only the phase requires the outcome
    name: "an exercise never opened",
    enters: ["submit refused: outcome missing", "start refused"],
    build: (): History => ({
      steps: [s("start", "sA", "olga"), s("start", "sA", "luca"), s("complete", "sA", "luca"), s("submit", "sA", "luca"), s("start", "sA", "ada")],
    }),
  },
];

const STATES = [...new Set(constructed.flatMap((c) => c.enters))];

const histories = {
  arbitrary: fc.record({ steps: fc.array(stepArbitrary, { minLength: 1, maxLength: 12 }) }),
  states: STATES,
  runs: 60,
  fixedSeeds: [20261213],
  constructed,
};

// ---------------------------------------------------------------- model

type Mark = { checked: boolean; note: string | null };
type Feedback = {
  label: string;
  interviewer: string;
  items: Item[];
  ordered: boolean;
  status: string;
  notes: string | null;
  opinion: string | null;
  exerciseOutcome: string | null;
  submittedAt: number | null;
  marks: Mark[];
};
type Attempt = { label: string; status: string; candidateId: string; exerciseId: string; answers: unknown; token: string };
type World = Record<string, { status: string; attempts: Attempt[]; feedbacks: Feedback[] }>;
type Outcome = { accepted: boolean; errors: string[]; result?: Record<string, unknown> };
type Expected = { steps: Array<{ outcome: Outcome; world: World }>; states: string[] };

const attemptLabel = (session: string) => `attempt of ${session}`;
const tokenLabel = (attempt: string) => `token of ${attempt}`;
const feedbackLabel = (session: string, interviewer: string) => `feedback of ${interviewer} on ${session}`;
const byOrder = <T extends { order: number }>(rows: readonly T[]) => [...rows].sort((a, b) => a.order - b.order);

/** The item a submission ticks, as the driver picks it: by order among the author's, or another member's, items */
function tickTarget(feedbacks: readonly Feedback[], c: Command): { feedback: Feedback; index: number } | "unknown" | null {
  if (c.target === "unknown") return "unknown";
  const feedback =
    c.target === "own"
      ? feedbacks.find((f) => f.interviewer === c.who)
      : [...feedbacks].sort((a, b) => a.interviewer.localeCompare(b.interviewer)).find((f) => f.interviewer !== c.who);
  if (!feedback || feedback.items.length === 0) return null;
  return { feedback, index: c.index % feedback.items.length };
}

function model(plan: Plan): Expected {
  const world: World = {};
  for (const x of SESSIONS) {
    world[x.id] = {
      status: "scheduled",
      attempts: x.attempt
        ? [{ label: x.attempt.id, status: x.attempt.status, candidateId: x.candidateId, exerciseId: x.attempt.exerciseId, answers: {}, token: tokenLabel(x.attempt.id) }]
        : [],
      feedbacks: x.drafts.map((d) => ({
        label: feedbackLabel(x.id, d.interviewer),
        interviewer: d.interviewer,
        items: d.items.map(({ source, sourceItemId, kind, text }) => ({ source, sourceItemId, kind, text })),
        ordered: true,
        status: "draft",
        notes: d.notes,
        opinion: null,
        exerciseOutcome: null,
        submittedAt: null,
        marks: d.items.map((i) => ({ checked: i.checked, note: null })),
      })),
    };
  }
  const states = new Set<string>();
  const steps: Expected["steps"] = [];

  for (const [i, c] of plan.commands.entries()) {
    const seed = SESSIONS.find((x) => x.id === c.session)!;
    const session = world[c.session]!;
    const errors: string[] = [];
    let result: Record<string, unknown> | undefined;
    const refs = { applicationId: seed.applicationId, candidateId: seed.candidateId, positionId: seed.positionId, sessionId: seed.id };
    const conductor = c.who === ADMIN || seed.panel.includes(c.who);
    switch (c.op) {
      // Moving the session along: who may and what it stores are the session-records laws
      case "start":
      case "complete": {
        if (!conductor) errors.push(CONDUCTOR);
        if (session.status !== (c.op === "start" ? "scheduled" : "in_progress")) errors.push(STATE);
        if (errors.length > 0) {
          if (c.op === "start") states.add("start refused");
          break;
        }
        if (c.op === "complete") {
          session.status = "completed";
          // An attempt in progress ends with its session; a pending one is cancelled
          for (const a of session.attempts) {
            if (a.status === "in_progress") a.status = "completed";
            else if (a.status === "pending") a.status = "cancelled";
          }
          break;
        }
        session.status = "in_progress";
        // Drafts: one per panel member, phase items then personalized questions; a draft already there stays
        const items: Item[] = [
          ...byOrder(seed.phaseItems).map((p) => ({ source: "phase", sourceItemId: p.id, kind: p.kind, text: p.text })),
          ...byOrder(seed.questions).map((q) => ({ source: "session", sourceItemId: q.id, kind: "question", text: q.text })),
        ];
        for (const member of seed.panel) {
          if (session.feedbacks.some((f) => f.interviewer === member)) {
            states.add("existing draft kept");
            continue;
          }
          states.add("drafts created at start");
          session.feedbacks.push({
            label: feedbackLabel(seed.id, member),
            interviewer: member,
            items: structuredClone(items),
            ordered: true,
            status: "draft",
            notes: null,
            opinion: null,
            exerciseOutcome: null,
            submittedAt: null,
            marks: items.map(() => ({ checked: false, note: null })),
          });
        }
        break;
      }
      // Open exercise: the panel or an admin, while live, on a phase with an exercise; one attempt per session
      case "open": {
        if (!conductor) errors.push(CONDUCTOR) && states.add("open refused: not on the panel");
        if (session.status !== "in_progress") errors.push(NOT_LIVE) && states.add("open refused: session not live");
        if (!seed.exercise) errors.push(NO_EXERCISE) && states.add("open refused: no exercise");
        if (errors.length > 0) break;
        const created = session.attempts.length === 0;
        states.add(created ? "attempt created" : "attempt reused");
        if (created) {
          const label = attemptLabel(seed.id);
          session.attempts.push({ label, status: "pending", candidateId: seed.candidateId, exerciseId: seed.exercise!, answers: {}, token: tokenLabel(label) });
        }
        const attempt = session.attempts[0]!;
        result = { ...refs, exerciseAttemptId: attempt.label, token: attempt.token, created };
        break;
      }
      // Submit: the author's started draft, not sent, a completed session, an outcome when there is an exercise or an attempt
      case "submit": {
        const own = session.feedbacks.find((f) => f.interviewer === c.who);
        // Someone off the panel never has a draft: the reason they get is that they are not on it
        if (!seed.panel.includes(c.who)) errors.push(NOT_PANEL) && states.add("submit refused: not on the panel");
        else if (!own) errors.push(NOT_STARTED) && states.add("submit refused: not started");
        if (own?.status === "submitted") errors.push(ALREADY_SENT) && states.add("submit refused: already sent");
        if (session.status !== "completed") errors.push(NOT_COMPLETED) && states.add("submit refused: session not completed");
        if (!c.opinion) errors.push(OPINION) && states.add("submit refused: opinion missing");
        const judged = seed.exercise !== null || session.attempts.length > 0;
        if (judged && !c.outcome) {
          errors.push(OUTCOME);
          states.add("submit refused: outcome missing");
          if (!seed.exercise) states.add("outcome required by an attempt alone");
        }
        if (errors.length > 0) break;
        if (!judged) states.add("submitted without an exercise");
        const target = tickTarget(session.feedbacks, c);
        if (target === "unknown") states.add("unknown item ticked");
        else if (target && target.feedback !== own) states.add("item of another member ticked");
        else if (target) {
          states.add("own item ticked");
          own!.marks[target.index] = { checked: c.checked, note: c.notes ?? null };
        }
        Object.assign(own!, { status: "submitted", notes: c.notes ?? null, opinion: c.opinion ?? null, exerciseOutcome: c.outcome ?? null, submittedAt: i });
        // The phase holds this session alone: it waits for the decision once every panel member has sent
        const complete = seed.panel.every((m) => session.feedbacks.some((f) => f.interviewer === m && f.status === "submitted"));
        states.add(complete ? "panel complete" : "panel partly in");
        result = { ...refs, applicationPhaseId: seed.applicationPhaseId, feedbackId: own!.label, phaseStatus: complete ? "awaiting_decision" : "session_planned" };
        break;
      }
    }
    steps.push({ outcome: { accepted: errors.length === 0, errors, ...(result ? { result } : {}) }, world: structuredClone(world) });
  }
  return { steps, states: [...states] };
}

// ---------------------------------------------------------------- driver

const BASE = Date.UTC(2027, 0, 1);
const MINUTE = 60_000;
/** The clock of step i, so a stored time names the step that wrote it */
const timeOf = (i: number) => BASE + (i + 1) * MINUTE;
const stepOf = (value: unknown): number | string | null => {
  if (value === null || value === undefined) return null;
  const index = ((value as Date).getTime() - BASE) / MINUTE - 1;
  return Number.isInteger(index) && index >= 0 ? index : `stray ${String(value)}`;
};

function seed() {
  const once = <T extends { id: string }>(rows: T[]) => [...new Map(rows.map((r) => [r.id, r])).values()];
  memoryPrisma.load({
    user: ACTORS.map((id) => ({ id, name: id, actor: id === ADMIN ? "admin" : "user", banned: false, emailVerified: true })),
    candidate: SESSIONS.map((x) => ({ id: x.candidateId, firstName: x.candidateId, lastName: "Neri" })),
    position: once(SESSIONS.map((x) => ({ id: x.positionId, title: "Dev", ownerId: "olga", engagementType: "internal", status: "open" }))),
    positionPhase: once(SESSIONS.map((x) => ({ id: x.positionPhaseId, positionId: x.positionId, name: "Tecnico", type: "technical", order: 1 }))),
    application: SESSIONS.map((x) => ({ id: x.applicationId, candidateId: x.candidateId, positionId: x.positionId, stage: "in_phases", decision: null, createdAt: new Date(BASE) })),
    applicationPhase: SESSIONS.map((x) => ({ id: x.applicationPhaseId, applicationId: x.applicationId, positionPhaseId: x.positionPhaseId, status: "session_planned" })),
    phaseSession: SESSIONS.map((x) => ({ id: x.id, applicationPhaseId: x.applicationPhaseId, status: "scheduled", scheduledAt: new Date(BASE + 3_600_000), durationMinutes: 60, meetingUrl: null, createdBy: "olga", sequence: 0, startedAt: null, endedAt: null })),
    sessionInterviewer: SESSIONS.flatMap((x) => x.panel.map((userId) => ({ id: `${x.id}-${userId}`, sessionId: x.id, userId }))),
    sessionPreparationItem: SESSIONS.flatMap((x) => x.questions.map((q) => ({ id: q.id, sessionId: x.id, text: q.text, order: q.order, origin: "manual", sourceRef: null }))),
    phasePreparation: once(SESSIONS.filter((x) => x.phaseItems.length > 0).map((x) => ({ id: `prep-${x.positionPhaseId}`, positionPhaseId: x.positionPhaseId, version: 0, updatedAt: new Date(BASE) }))),
    phasePreparationItem: once(SESSIONS.flatMap((x) => x.phaseItems.map((p) => ({ id: p.id, preparationId: `prep-${x.positionPhaseId}`, kind: p.kind, text: p.text, origin: "manual", order: p.order })))),
    exercise: [
      { id: "exX", title: "Esercizio", positionId: "posX", positionPhaseId: "ppX", createdBy: "olga", createdAt: new Date(BASE) },
      // Detached from its phase after sD's attempt was made
      { id: "exDet", title: "Esercizio staccato", positionId: "posZ", positionPhaseId: null, createdBy: "olga", createdAt: new Date(BASE) },
    ],
    exerciseAttempt: SESSIONS.flatMap((x) =>
      x.attempt ? [{ id: x.attempt.id, phaseSessionId: x.id, candidateId: x.candidateId, exerciseId: x.attempt.exerciseId, status: x.attempt.status, token: x.attempt.token, answers: {}, startedAt: null, completedAt: null }] : [],
    ),
    sessionFeedback: SESSIONS.flatMap((x) => x.drafts.map((d) => ({ id: d.id, sessionId: x.id, interviewerId: d.interviewer, status: "draft", notes: d.notes, exerciseOutcome: null, submittedAt: null }))),
    sessionFeedbackItem: SESSIONS.flatMap((x) => x.drafts.flatMap((d) => d.items.map((item, order) => ({ id: item.id, feedbackId: d.id, source: item.source, sourceItemId: item.sourceItemId, kind: item.kind, text: item.text, order, checked: item.checked, note: null })))),
  });
}

type StepObserved = { accepted: boolean; error?: string; crash?: boolean; result?: unknown; world: World };

/** Every attempt and feedback read back; ids and tokens named by what they belong to */
function read(): { world: World; labels: Map<string, string> } {
  const db = memoryPrisma.snapshot();
  const labels = new Map<string, string>();
  const world: World = {};
  for (const x of SESSIONS) {
    const attempts = (db.exerciseAttempt ?? []).filter((a) => a.phaseSessionId === x.id);
    const feedbacks = (db.sessionFeedback ?? []).filter((f) => f.sessionId === x.id).sort((a, b) => String(a.interviewerId).localeCompare(String(b.interviewerId)));
    world[x.id] = {
      status: (db.phaseSession ?? []).find((row) => row.id === x.id)!.status as string,
      attempts: attempts.map((a) => {
        const label = x.attempt?.id === a.id ? (a.id as string) : attemptLabel(x.id);
        labels.set(a.id as string, label);
        labels.set(a.token as string, tokenLabel(label));
        return { label, status: a.status as string, candidateId: a.candidateId as string, exerciseId: a.exerciseId as string, answers: a.answers, token: tokenLabel(label) };
      }),
      feedbacks: feedbacks.map((f) => {
        const label = feedbackLabel(x.id, f.interviewerId as string);
        labels.set(f.id as string, label);
        const items = (db.sessionFeedbackItem ?? []).filter((item) => item.feedbackId === f.id).sort((a, b) => (a.order as number) - (b.order as number));
        return {
          label,
          interviewer: f.interviewerId as string,
          items: items.map((item) => ({ source: item.source as string, sourceItemId: item.sourceItemId as string, kind: item.kind as string, text: item.text as string })),
          ordered: items.every((item, k) => typeof item.order === "number" && (k === 0 || item.order > (items[k - 1]!.order as number))),
          status: f.status as string,
          notes: (f.notes as string | null | undefined) ?? null,
          opinion: (f.opinion as string | null | undefined) ?? null,
          exerciseOutcome: (f.exerciseOutcome as string | null | undefined) ?? null,
          submittedAt: stepOf(f.submittedAt) as number | null,
          marks: items.map((item) => ({ checked: item.checked as boolean, note: (item.note as string | null | undefined) ?? null })),
        };
      }),
    };
  }
  return { world, labels };
}

/** The ids of the items a submission ticks, picked from the database the way the model picks them */
function tickedItems(c: Command): Array<{ id: string; checked: boolean; note?: string }> {
  if (c.target === "unknown") return [{ id: "missing-item", checked: c.checked, ...(c.notes ? { note: c.notes } : {}) }];
  const db = memoryPrisma.snapshot();
  const feedbacks = (db.sessionFeedback ?? []).filter((f) => f.sessionId === c.session).sort((a, b) => String(a.interviewerId).localeCompare(String(b.interviewerId)));
  const feedback = c.target === "own" ? feedbacks.find((f) => f.interviewerId === c.who) : feedbacks.find((f) => f.interviewerId !== c.who);
  const items = (db.sessionFeedbackItem ?? []).filter((item) => item.feedbackId === feedback?.id).sort((a, b) => (a.order as number) - (b.order as number));
  if (items.length === 0) return [];
  return [{ id: items[c.index % items.length]!.id as string, checked: c.checked, ...(c.notes ? { note: c.notes } : {}) }];
}

async function run(c: Command): Promise<unknown> {
  const actor = { userId: c.who, role: c.who === ADMIN ? ("admin" as const) : ("user" as const) };
  switch (c.op) {
    case "start":
      return startSession(actor, { sessionId: c.session });
    case "complete":
      return completeSession(actor, { sessionId: c.session });
    case "open":
      return openSessionExercise(actor, { sessionId: c.session });
    case "submit":
      return submitFeedback(actor, {
        sessionId: c.session,
        items: tickedItems(c),
        ...(c.notes === undefined ? {} : { notes: c.notes }),
        ...(c.opinion === undefined ? {} : { opinion: c.opinion }),
        ...(c.outcome === undefined ? {} : { exerciseOutcome: c.outcome }),
      });
  }
}

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(BASE);
  try {
    seed();
    for (const [i, c] of plan.commands.entries()) {
      vi.setSystemTime(timeOf(i));
      let outcome: Omit<StepObserved, "world"> = { accepted: true };
      try {
        const result = await run(c);
        outcome = { accepted: true, result: c.op === "open" || c.op === "submit" ? result : undefined };
      } catch (error) {
        outcome = { accepted: false, error: String((error as Error).message ?? error), crash: !(error instanceof UserError) };
      }
      const { world, labels } = read();
      const result =
        outcome.result === undefined
          ? undefined
          : Object.fromEntries(Object.entries(outcome.result as Record<string, unknown>).map(([key, value]) => [key, typeof value === "string" ? (labels.get(value) ?? value) : value]));
      observe(`step ${i}`, { ...outcome, result, world });
    }
  } finally {
    vi.useRealTimers();
  }
}

// ---------------------------------------------------------------- checks

/** The part of the world each law speaks about */
const VIEWS = {
  open: (w: World) => Object.fromEntries(Object.entries(w).map(([id, x]) => [id, x.attempts])),
  drafts: (w: World) => Object.fromEntries(Object.entries(w).map(([id, x]) => [id, x.feedbacks.map(({ label, interviewer, items, ordered }) => ({ label, interviewer, items, ordered }))])),
  submit: (w: World) =>
    Object.fromEntries(
      Object.entries(w).map(([id, x]) => [id, x.feedbacks.map(({ interviewer, status, notes, opinion, exerciseOutcome, submittedAt, marks }) => ({ interviewer, status, notes, opinion, exerciseOutcome, submittedAt, marks }))]),
    ),
} as const;
type LawKey = keyof typeof VIEWS;
const LAWS: Record<LawKey, string> = { open: "open exercise", drafts: "drafts", submit: "submit" };
const OPS_OF: Record<LawKey, readonly Op[]> = { open: ["open"], drafts: ["start"], submit: ["submit"] };

/** Acceptance, refusal reason and result of the law's own commands; its part of the world after every step */
function checkOf(key: LawKey) {
  const law = LAWS[key];
  return (plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict => {
    for (const o of trace) {
      if (!o.checkpoint.startsWith("step ")) continue;
      const i = Number(o.checkpoint.slice(5));
      const seen = o.value as StepObserved;
      const want = expected.steps[i]!;
      if (seen.crash) return violation(o.checkpoint, `crashed: ${seen.error}`, law);
      const own = OPS_OF[key].includes(plan.commands[i]!.op);
      if (own) {
        const verdict = differs(`${o.checkpoint} accepted`, law, seen.accepted, want.outcome.accepted);
        if (verdict) return verdict;
        if (!seen.accepted && !want.outcome.errors.includes(seen.error!))
          return violation(o.checkpoint, `refused with "${seen.error}", expected one of ${JSON.stringify(want.outcome.errors)}`, law);
        if (want.outcome.result) {
          const result = differs(`${o.checkpoint} result`, law, seen.result, want.outcome.result);
          if (result) return result;
        }
      }
      const world = differs(`${o.checkpoint} ${key}`, law, VIEWS[key](seen.world), VIEWS[key](want.world));
      if (world) return world;
    }
    return pass;
  };
}

const editStep = (trace: ReadonlyArray<Observation>, index: number, edit: (seen: StepObserved) => void) =>
  trace.map((o) => {
    if (o.checkpoint !== `step ${index}`) return o;
    const value = structuredClone(o.value) as StepObserved;
    edit(value);
    return { ...o, value };
  });

const common = {
  histories,
  resolve,
  model,
  reached: (_plan: Plan, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states,
  driver,
};

describe("the panel's work on a session", () => {
  oracleProperty({
    owns: ["lib/services/session-exercises.ts#openSessionExercise"],
    id: "panel-work/open-exercise",
    ...common,
    law: {
      statement:
        "For every open of a session's exercise: only its panel or an admin opens it, only while the session is in progress and its phase has an exercise; the first open creates a pending attempt of the phase's exercise for the session's candidate, with no answers, and every later open returns that same attempt and token; the result names the application, candidate, position, session, attempt, token and whether this open created it.",
      authority: AUTHORITY,
      limits: "The token's format is not judged, only that the result's token is the attempt's.",
    },
    check: checkOf("open"),
    calibrations: [
      {
        name: "a second attempt for the same session",
        law: LAWS.open,
        history: { constructed: "a panel's interview" },
        corrupt: (trace) => editStep(trace, 2, (seen) => void seen.world.sA!.attempts.push({ ...seen.world.sA!.attempts[0]!, label: "another attempt" })),
      },
      {
        name: "an outsider opens the exercise",
        law: LAWS.open,
        history: { constructed: "refusals" },
        corrupt: (trace) => editStep(trace, 2, (seen) => void Object.assign(seen, { accepted: true, error: undefined })),
      },
      {
        name: "a reused attempt reported as new",
        law: LAWS.open,
        history: { constructed: "a panel's interview" },
        corrupt: (trace) => editStep(trace, 2, (seen) => void ((seen.result as Record<string, unknown>).created = true)),
      },
    ],
  });

  oracleProperty({
    owns: ["lib/services/session-feedback.ts#createFeedbackDrafts"],
    id: "panel-work/drafts",
    ...common,
    law: {
      statement:
        "For every session started, each panel member without a draft gets one: the phase preparation's items in their order, then the session's personalized questions in theirs, each with its source, kind and text; a draft a member already has stays as it was.",
      authority: AUTHORITY,
      limits: "Drafts made by an admin's correction run the same code and are judged by the turn oracle only for what they leave owed.",
    },
    check: checkOf("drafts"),
    calibrations: [
      {
        name: "questions before the phase items",
        law: LAWS.drafts,
        history: { constructed: "a panel's interview" },
        corrupt: (trace) => editStep(trace, 0, (seen) => void seen.world.sA!.feedbacks[0]!.items.reverse()),
      },
      {
        name: "an existing draft replaced",
        law: LAWS.drafts,
        history: { constructed: "a draft from before" },
        corrupt: (trace) => editStep(trace, 0, (seen) => void (seen.world.sC!.feedbacks[0]!.items = seen.world.sC!.feedbacks[1]!.items)),
      },
    ],
  });

  oracleProperty({
    owns: ["lib/services/session-feedback.ts#submitFeedback"],
    id: "panel-work/submit",
    ...common,
    law: {
      statement:
        "For every feedback submitted: it needs the author on the panel with a draft not yet sent, a completed session, the author's opinion on going on with the candidate, and an outcome when the phase has an exercise or the session an attempt; it stores the opinion, notes and outcome sent (none when not sent), the time, and the ticks and notes of the author's own items only; it returns the application, candidate, position, session, phase, feedback and the phase status after it; a refused one changes nothing.",
      authority: AUTHORITY,
      limits: "Each session is alone in its phase, so the phase status follows that session; the turn oracle judges phases with several sessions.",
    },
    check: checkOf("submit"),
    calibrations: [
      {
        name: "another member's item ticked",
        law: LAWS.submit,
        history: { constructed: "a draft from before" },
        corrupt: (trace) => editStep(trace, 3, (seen) => void (seen.world.sC!.feedbacks[0]!.marks[0] = { checked: false, note: null })),
      },
      {
        name: "an attempt's outcome not required",
        law: LAWS.submit,
        history: { constructed: "a detached exercise" },
        corrupt: (trace) => editStep(trace, 3, (seen) => void Object.assign(seen, { accepted: true, error: undefined })),
      },
      {
        name: "a missing opinion accepted",
        law: LAWS.submit,
        history: { constructed: "refusals" },
        corrupt: (trace) => editStep(trace, 9, (seen) => void Object.assign(seen, { accepted: true, error: undefined })),
      },
      {
        name: "the wrong phase status returned",
        law: LAWS.submit,
        history: { constructed: "a panel's interview" },
        corrupt: (trace) => editStep(trace, 4, (seen) => void ((seen.result as Record<string, unknown>).phaseStatus = "awaiting_decision")),
      },
    ],
  });
});

describe("reads of the panel's work", () => {
  oracleProperty({
    owns: ["lib/services/session-exercises.ts#openSessionExercise", "lib/services/session-feedback.ts#createFeedbackDrafts", "lib/services/session-feedback.ts#submitFeedback"],
    ...projectedReads({ id: "panel-work/projected-reads", histories, resolve, driver }),
    check: checkProjectedReads,
  });
});
