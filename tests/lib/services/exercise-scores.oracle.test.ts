/**
 * This oracle owns the exercise points each interviewer records in their own
 * feedback. It owns lib/services/exercise-scores.ts.
 *
 * ```ts
 * saveExerciseScores(db, ivo, { sessionId: "s1", scores: { open: { score: 6, … } } })
 * // → Ivo's feedback of s1: open 6, the multiple-choice answers 10 and 0 as they are right or wrong, total only when every answer has points
 * saveExerciseScores(db, luca, { sessionId: "s1", … }) // → refused: Luca has sent his feedback
 * saveExerciseScores(db, olga, { sessionId: "s1", … }) // → refused: Olga is not on the panel
 * ```
 *
 * The law, from decision 13 by Paolo Bernardini (GitHub violabg),
 * 2026-12-12 (next-steps/PERMISSIONS_DECISIONS.md): "Individual score per
 * assigned interviewer, AI evaluation available to each, editable until
 * their own submission." With decision 11 ("Own feedback: assigned only
 * (admin only if assigned)"). For every save of exercise points: it is
 * accepted only from an enabled member of the session's panel whose own
 * feedback is open (the session started) and not sent, when the session has
 * an exercise the candidate delivered, and every scored question is an
 * answered, non-codebase question of that exercise; then the user's own
 * feedback holds exactly the given points, a multiple-choice answer scored
 * 10 when right and 0 when wrong whatever was sent, and a 0-100 total (the
 * points over 10 per answered question, rounded) only when every answered
 * question has points; every other feedback and the exercise's final
 * evaluation stay as they were. Refused, nothing changes.
 *
 * How the oracle knows. The model keeps each feedback's points and total as
 * plain values, scoring the choices from the seeded right answers; the
 * driver runs the real service on the in-memory database
 * (tests/mocks/memory-prisma.ts) and reads back every feedback and the
 * evaluation after every step.
 *
 * Limits: the points range (0-10) is checked by the action's schema, not
 * here; who reads the points of others follows the feedback visibility
 * rule, judged by the visibility oracle.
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
import {
  EXERCISE_NOT_DELIVERED_MESSAGE,
  INVALID_CHOICE_MESSAGE,
  INVALID_SCORED_QUESTION_MESSAGE,
  NO_EXERCISE_MESSAGE,
  SCORES_NOT_OPEN_MESSAGE,
  SCORES_SENT_MESSAGE,
  saveExerciseScores,
  type AnswerScore,
} from "@/lib/services/exercise-scores";
import { UserError } from "@/lib/services/user-error";
import type { DbClient } from "@/lib/services/applications";

const AUTHORITY =
  'Decision 13 by Paolo Bernardini (GitHub violabg), 2026-12-12, next-steps/PERMISSIONS_DECISIONS.md: "Individual score per assigned interviewer, AI evaluation available to each, editable until their own submission." With decision 11: "Own feedback: assigned only (admin only if assigned)."';

const SESSION_EXPIRED = "Sessione scaduta. Accedi di nuovo per continuare.";
const NOT_FOUND = "Sessione non trovata";
const NOT_ON_PANEL = "Non partecipi a questa sessione";

const USERS = {
  ivo: { actor: "interviewer", banned: false },
  luca: { actor: "interviewer", banned: false },
  olga: { actor: "owner", banned: false },
  ada: { actor: "admin", banned: false },
  bina: { actor: "interviewer", banned: true },
} as const;
type UserId = keyof typeof USERS;
const ACTORS = Object.keys(USERS) as UserId[];

/** The exercise's questions; `answer` is what the candidate sent (undefined: no answer) */
const QUESTIONS = [
  { id: "mc1", type: "multiple_choice", options: ["200", "404"], correctAnswer: 0, answer: "0" },
  { id: "mc2", type: "multiple_choice", options: ["GET", "PUT", "POST"], correctAnswer: 2, answer: 1 },
  { id: "open", type: "open_question", options: [], correctAnswer: null, answer: "Spiego" },
  { id: "code", type: "code_snippet", options: [], correctAnswer: null, answer: { code: "sort()" } },
  { id: "blank", type: "open_question", options: [], correctAnswer: null, answer: undefined },
  { id: "repo", type: "codebase", options: [], correctAnswer: null, answer: "fatto" },
] as const;
/** A choice the candidate answered with an index outside the options */
const BROKEN_CHOICE = { id: "mc9", type: "multiple_choice", options: ["a", "b"], correctAnswer: 0, answer: "7" } as const;
type QuestionId = (typeof QUESTIONS)[number]["id"] | "mc9" | "ghost";

/** Sessions: status, panel, which feedbacks are sent, the exercise and its state */
const SESSIONS = {
  s1: { status: "in_progress", panel: ["ivo", "luca", "ada", "bina"] as UserId[], sent: ["luca"] as UserId[], attempt: "completed" as const, questions: QUESTIONS.map((q) => q.id) as QuestionId[] },
  s2: { status: "scheduled", panel: ["ivo"] as UserId[], sent: [] as UserId[], attempt: "completed" as const, questions: QUESTIONS.map((q) => q.id) as QuestionId[] },
  s3: { status: "in_progress", panel: ["ivo"] as UserId[], sent: [] as UserId[], attempt: "in_progress" as const, questions: QUESTIONS.map((q) => q.id) as QuestionId[] },
  s4: { status: "completed", panel: ["ivo"] as UserId[], sent: [] as UserId[], attempt: null, questions: [] as QuestionId[] },
  s5: { status: "completed", panel: ["luca"] as UserId[], sent: [] as UserId[], attempt: "completed" as const, questions: ["open", "mc9"] as QuestionId[] },
  // Delivered with nothing to score: an unanswered question and the codebase part
  s6: { status: "completed", panel: ["luca"] as UserId[], sent: [] as UserId[], attempt: "completed" as const, questions: ["blank", "repo"] as QuestionId[] },
};
type SessionId = keyof typeof SESSIONS;
const SESSION_IDS = Object.keys(SESSIONS) as SessionId[];
const started = (id: SessionId) => SESSIONS[id].status !== "scheduled";

/** The exercise each session's attempt is of: sessions with the same questions share one */
const EXERCISE_OF: Record<SessionId, string> = { s1: "ex1", s2: "ex1", s3: "ex1", s4: "ex1", s5: "ex2", s6: "ex3" };
const questionOf = (id: QuestionId) => [...QUESTIONS, BROKEN_CHOICE].find((q) => q.id === id);
/** Points of a right or wrong choice; null: the choice cannot be judged */
const choicePoints = (id: QuestionId): number | null => {
  const q = questionOf(id)!;
  const index = typeof q.answer === "number" ? q.answer : Number(q.answer);
  return index >= 0 && index < q.options.length ? (index === q.correctAnswer ? 10 : 0) : null;
};

/** Points the client sends: each a set of answers with their points */
const SCORE_SETS: Partial<Record<QuestionId, number>>[] = [
  { open: 6, code: 9 },
  { open: 3 },
  { open: 7, code: 4, mc1: 0, mc2: 10 },
  { open: 5, blank: 8 },
  { open: 5, repo: 8 },
  { open: 2, ghost: 8 },
  {},
  { open: 10, code: 0 },
];

type Step = { actor: number; session: number; scores: number };
type History = { steps: Step[] };
type Command = { actor: UserId; sessionId: string; scores: Record<string, AnswerScore> };
type Plan = { history: History; commands: Command[] };

const answer = (score: number): AnswerScore => ({ score, strengths: score > 5 ? ["Chiaro"] : [], weaknesses: score > 5 ? [] : ["Incompleto"] });

const resolve = (history: History): Plan => ({
  history,
  commands: history.steps.map((s) => ({
    actor: ACTORS[s.actor]!,
    sessionId: SESSION_IDS[s.session] ?? "missing",
    scores: Object.fromEntries(Object.entries(SCORE_SETS[s.scores]!).map(([id, score]) => [id, answer(score!)])),
  })),
});

const st = (actor: UserId, session: number, scores: number): Step => ({ actor: ACTORS.indexOf(actor), session, scores });
const constructed = [
  {
    name: "points saved and changed",
    enters: ["points saved", "points changed before sending", "total with every answer", "no total while answers miss points", "choices scored by the answer", "admin on the panel saves", "nothing scored"],
    build: (): History => ({ steps: [st("ivo", 0, 1), st("ivo", 0, 0), st("ada", 0, 2), st("ivo", 0, 6), st("ivo", 0, 7)] }),
  },
  {
    name: "points refused",
    enters: ["refused: not on the panel", "refused: feedback sent", "refused: session not started", "refused: exercise not delivered", "refused: no exercise", "refused: unanswered question", "refused: codebase question", "refused: unknown question"],
    build: (): History => ({
      steps: [st("olga", 0, 0), st("luca", 0, 0), st("ivo", 1, 0), st("ivo", 2, 0), st("ivo", 3, 0), st("ivo", 0, 3), st("ivo", 0, 4), st("ivo", 0, 5)],
    }),
  },
  {
    name: "more refusals",
    enters: ["refused: admin not on the panel", "refused: disabled user", "refused: unknown session", "refused: choice not judged", "nothing to score"],
    build: (): History => ({ steps: [st("bina", 0, 0), st("ivo", 6, 0), st("luca", 4, 1), st("ada", 2, 0), st("luca", 5, 6)] }),
  },
];

const histories = {
  arbitrary: fc.record({
    steps: fc.array(fc.record({ actor: fc.nat(ACTORS.length - 1), session: fc.nat(SESSION_IDS.length), scores: fc.nat(SCORE_SETS.length - 1) }), { minLength: 1, maxLength: 8 }),
  }),
  states: [...new Set(constructed.flatMap((c) => c.enters))],
  runs: 80,
  fixedSeeds: [20261213],
  constructed,
};

// ---------------------------------------------------------------- model

type Points = { scores: Record<string, AnswerScore> | null; total: number | null };
type Tables = { feedbacks: Record<string, Points>; evaluation: string | null };
type StepExpected = { accepted: boolean; error?: string; refs?: Record<string, string>; tables: Tables };
type Expected = { steps: StepExpected[]; states: string[] };

const feedbackId = (session: SessionId, user: UserId) => `${session}-${user}`;
const FEEDBACK_IDS = SESSION_IDS.filter(started).flatMap((id) => SESSIONS[id].panel.map((u) => feedbackId(id, u)));
/** A sent feedback's points before the history */
const SENT_POINTS: Points = { scores: { open: answer(4) }, total: null };
const seededPoints = (id: string): Points => (SESSIONS[id.split("-")[0] as SessionId].sent.includes(id.split("-")[1] as UserId) ? structuredClone(SENT_POINTS) : { scores: null, total: null });

const answered = (session: SessionId) => SESSIONS[session].questions.filter((id) => questionOf(id)!.answer !== undefined && questionOf(id)!.type !== "codebase");

function model(plan: Plan): Expected {
  const tables: Tables = { feedbacks: Object.fromEntries(FEEDBACK_IDS.map((id) => [id, seededPoints(id)])), evaluation: "ev1" };
  const states = new Set<string>();
  const steps: StepExpected[] = [];
  for (const c of plan.commands) {
    const id = c.sessionId as SessionId;
    const session = SESSIONS[id];
    const user = USERS[c.actor];
    const sent = Object.keys(c.scores) as QuestionId[];
    const evaluable = session ? answered(id) : [];
    let error: string | undefined;
    if (!session) [error] = [NOT_FOUND, states.add("refused: unknown session")];
    else if (user.banned) [error] = [SESSION_EXPIRED, states.add("refused: disabled user")];
    else if (!session.panel.includes(c.actor)) {
      error = user.actor === "admin" ? NOT_ON_PANEL : CONDUCTOR_MESSAGE;
      states.add(user.actor === "admin" ? "refused: admin not on the panel" : "refused: not on the panel");
    }
    else if (!started(id)) [error] = [SCORES_NOT_OPEN_MESSAGE, states.add("refused: session not started")];
    else if (session.sent.includes(c.actor)) [error] = [SCORES_SENT_MESSAGE, states.add("refused: feedback sent")];
    else if (!session.attempt) [error] = [NO_EXERCISE_MESSAGE, states.add("refused: no exercise")];
    else if (session.attempt !== "completed") [error] = [EXERCISE_NOT_DELIVERED_MESSAGE, states.add("refused: exercise not delivered")];
    else if (sent.some((q) => !evaluable.includes(q))) {
      error = INVALID_SCORED_QUESTION_MESSAGE;
      const wrong = sent.find((q) => !evaluable.includes(q))!;
      states.add(!questionOf(wrong) || !session.questions.includes(wrong) ? "refused: unknown question" : questionOf(wrong)!.type === "codebase" ? "refused: codebase question" : "refused: unanswered question");
    } else if (evaluable.some((q) => questionOf(q)!.type === "multiple_choice" && choicePoints(q) === null)) [error] = [INVALID_CHOICE_MESSAGE, states.add("refused: choice not judged")];
    else {
      const key = feedbackId(id, c.actor);
      const scores: Record<string, AnswerScore> = { ...c.scores };
      for (const q of evaluable) {
        if (questionOf(q)!.type === "multiple_choice") {
          scores[q] = { score: choicePoints(q)!, strengths: [], weaknesses: [] };
          if (q in c.scores) states.add("choices scored by the answer");
        }
      }
      const complete = evaluable.every((q) => q in scores);
      const values = Object.values(scores);
      const total = complete && values.length > 0 ? Math.round((values.reduce((sum, a) => sum + a.score, 0) / (values.length * 10)) * 100) : null;
      if (tables.feedbacks[key]!.scores) states.add("points changed before sending");
      states.add(complete ? "total with every answer" : "no total while answers miss points");
      if (sent.length === 0) states.add("nothing scored");
      if (evaluable.length === 0) states.add("nothing to score");
      if (user.actor === "admin") states.add("admin on the panel saves");
      tables.feedbacks[key] = { scores, total };
      states.add("points saved");
    }
    const refs = error ? undefined : { applicationId: "app1", candidateId: "c1", positionId: "pos1", sessionId: id, applicationPhaseId: "ap1" };
    steps.push({ accepted: !error, ...(error ? { error } : {}), ...(refs ? { refs } : {}), tables: structuredClone(tables) });
  }
  return { steps, states: [...states] };
}

// ---------------------------------------------------------------- driver

function seed() {
  const questionRow = (q: (typeof QUESTIONS)[number] | typeof BROKEN_CHOICE) => ({
    id: q.id, type: q.type, question: `Domanda ${q.id}`, keywords: [], explanation: null, options: [...q.options], correctAnswer: q.correctAnswer,
    sampleAnswer: null, codeSnippet: null, sampleSolution: null, language: null, repositoryUrl: null, archiveUrl: null, archiveName: null, archiveSize: null, timeLimit: null,
    isFavorite: false, createdBy: "olga", createdAt: new Date(0),
  });
  const attempts = SESSION_IDS.filter((id) => SESSIONS[id].attempt);
  memoryPrisma.load({
    user: ACTORS.map((id) => ({ id, name: id, actor: USERS[id].actor, banned: USERS[id].banned, emailVerified: true })),
    candidate: [{ id: "c1", firstName: "Carla", lastName: "Neri" }],
    position: [{ id: "pos1", title: "Dev", ownerId: "olga", engagementType: "internal", status: "open" }],
    positionPhase: [{ id: "p1", positionId: "pos1", name: "Tecnico", type: "technical", order: 1 }],
    application: [{ id: "app1", candidateId: "c1", positionId: "pos1", stage: "in_phases", decision: null, createdAt: new Date(0) }],
    applicationPhase: [{ id: "ap1", applicationId: "app1", positionPhaseId: "p1", status: "session_planned" }],
    phaseSession: SESSION_IDS.map((id, i) => ({ id, applicationPhaseId: "ap1", status: SESSIONS[id].status, scheduledAt: new Date(i), durationMinutes: 60, meetingUrl: null, sequence: 0, startedAt: null, endedAt: null, createdAt: new Date(0) })),
    sessionInterviewer: SESSION_IDS.flatMap((id) => SESSIONS[id].panel.map((userId) => ({ id: `si-${id}-${userId}`, sessionId: id, userId }))),
    sessionFeedback: FEEDBACK_IDS.map((id) => {
      const points = seededPoints(id);
      const sent = points.scores !== null;
      return { id, sessionId: id.split("-")[0], interviewerId: id.split("-")[1], status: sent ? "submitted" : "draft", notes: null, exerciseOutcome: null, practicalInfo: null, exerciseScores: points.scores, exerciseScore: points.total, submittedAt: sent ? new Date(5) : null, createdAt: new Date(0) };
    }),
    question: [...QUESTIONS, BROKEN_CHOICE].map(questionRow),
    exercise: [...new Set(Object.values(EXERCISE_OF))].map((id) => ({ id, title: `Esercizio ${id}`, positionId: "pos1", createdBy: "olga", createdAt: new Date(0) })),
    // Each exercise lists its questions in reverse: the points never depend on the order
    exerciseQuestion: (["s1", "s5", "s6"] as SessionId[]).flatMap((id) =>
      SESSIONS[id].questions.map((q, order, all) => ({ id: `eq-${EXERCISE_OF[id]}-${q}`, exerciseId: EXERCISE_OF[id], questionId: q, order: all.length - order })),
    ),
    exerciseAttempt: attempts.map((id) => ({
      id: `at-${id}`, phaseSessionId: id, candidateId: "c1", exerciseId: EXERCISE_OF[id], status: SESSIONS[id].attempt, token: `t-${id}`, createdAt: new Date(0),
      answers: Object.fromEntries(SESSIONS[id].questions.flatMap((q) => (questionOf(q)!.answer === undefined ? [] : [[q, questionOf(q)!.answer]]))),
    })),
    evaluation: [{ id: "ev1", title: "Esercizio", exerciseAttemptId: "at-s1", evaluation: "Buono", strengths: [], weaknesses: [], exerciseScore: 70, createdBy: "ivo", createdAt: new Date(0) }],
  });
}

function readTables(): Tables {
  const db = memoryPrisma.snapshot();
  return {
    feedbacks: Object.fromEntries(
      FEEDBACK_IDS.map((id) => {
        const row = (db.sessionFeedback ?? []).find((f) => f.id === id)!;
        return [id, { scores: (row.exerciseScores ?? null) as Points["scores"], total: (row.exerciseScore ?? null) as number | null }];
      }),
    ),
    evaluation: ((db.evaluation ?? []).find((e) => e.exerciseAttemptId === "at-s1")?.id as string | undefined) ?? null,
  };
}

type StepObserved = { accepted: boolean; error?: string; crash?: boolean; refs?: unknown; tables: Tables };

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  seed();
  for (const [i, c] of plan.commands.entries()) {
    let outcome: Omit<StepObserved, "tables">;
    try {
      const refs = await saveExerciseScores(memoryPrisma.client as unknown as DbClient, { userId: c.actor, role: USERS[c.actor].actor === "admin" ? "admin" : "user" }, { sessionId: c.sessionId, scores: structuredClone(c.scores) });
      outcome = { accepted: true, refs };
    } catch (error) {
      outcome = { accepted: false, error: String((error as Error).message ?? error), crash: !(error instanceof UserError) };
    }
    observe(`step ${i}`, { ...outcome, tables: readTables() });
  }
}

const LAW = "exercise points";
function check(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  for (const o of trace) {
    const index = Number(o.checkpoint.slice(5));
    const seen = o.value as StepObserved;
    const want = expected.steps[index]!;
    if (seen.crash) return violation(o.checkpoint, `crashed: ${seen.error}`, LAW);
    const verdict =
      differs(`${o.checkpoint} accepted`, LAW, seen.accepted, want.accepted) ??
      differs(`${o.checkpoint} error`, LAW, seen.error, want.error) ??
      differs(`${o.checkpoint} refs`, LAW, seen.refs, want.refs) ??
      differs(`${o.checkpoint} feedback points`, LAW, seen.tables.feedbacks, want.tables.feedbacks) ??
      differs(`${o.checkpoint} final evaluation`, LAW, seen.tables.evaluation, want.tables.evaluation);
    if (verdict) return verdict;
  }
  return pass;
}

const editStep = (trace: ReadonlyArray<Observation>, index: number, edit: (seen: StepObserved) => StepObserved) =>
  trace.map((o) => (o.checkpoint === `step ${index}` ? { ...o, value: edit(structuredClone(o.value) as StepObserved) } : o));

describe("exercise points of each interviewer", () => {
  oracleProperty({
    owns: ["lib/services/exercise-scores.ts"],
    id: "exercise-scores/save",
    histories,
    resolve,
    model,
    reached: (_plan: Plan, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states,
    driver,
    law: {
      statement:
        "For every save of exercise points: accepted only from an enabled member of the session's panel whose own feedback is open and not sent, when the session has an exercise the candidate delivered and every scored question is an answered, non-codebase question of it; then the user's own feedback holds exactly the given points, a multiple-choice answer 10 when right and 0 when wrong whatever was sent, and a 0-100 total (points over 10 per answered question, rounded) only when every answered question has points; other feedbacks and the final evaluation unchanged, and it returns the ids the action refreshes (application, candidate, position, session, phase); refused, nothing changes.",
      authority: AUTHORITY,
      limits: "The 0-10 range of a point is checked by the action's schema; who reads others' points follows the feedback visibility rule, judged by the visibility oracle.",
    },
    check,
    calibrations: [
      {
        name: "the sent choice points kept",
        law: LAW,
        history: { constructed: "points saved and changed" },
        corrupt: (trace) => editStep(trace, 2, (seen) => {
          seen.tables.feedbacks["s1-ada"]!.scores!.mc1 = answer(0);
          return seen;
        }),
      },
      {
        name: "a total without every answer",
        law: LAW,
        history: { constructed: "points saved and changed" },
        corrupt: (trace) => editStep(trace, 0, (seen) => {
          seen.tables.feedbacks["s1-ivo"]!.total = 30;
          return seen;
        }),
      },
      {
        name: "a sent feedback's points changed",
        law: LAW,
        history: { constructed: "points refused" },
        corrupt: (trace) => editStep(trace, 1, (seen) => ({ ...seen, accepted: true, error: undefined })),
      },
    ],
  });
});

describe("reads of exercise-scores", () => {
  oracleProperty({
    owns: [
      "lib/services/exercise-scores.ts",
    ],
    ...projectedReads({ id: "exercise-scores/projected-reads", histories, resolve, driver }),
    check: checkProjectedReads,
  });
});
