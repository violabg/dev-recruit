/**
 * This oracle owns the exercise points each interviewer records in their own
 * feedback, and the AI proposals kept beside them. It owns
 * lib/services/exercise-scores.ts.
 *
 * ```ts
 * evaluateExerciseAttemptAnswerAction("at-s1", "open") // → Ivo's feedback of s1: the AI's proposal for "open", 6
 *                                                      // → the points of "open": 6 when it had none, unchanged when he had given them
 * saveExerciseScores(db, ivo, { sessionId: "s1", scores: { open: { score: 8 } } })
 * // → "open" 8, the proposal still 6, the choices 10 and 0 as they are right or wrong, a total only when every answer has points
 * saveExerciseScores(db, luca, { sessionId: "s1", … }) // → refused: Luca has sent his feedback
 * ```
 *
 * Why does a proposal that comes back late not count? Asking the AI takes
 * seconds, and several answers are asked at once: when a proposal arrives,
 * the points may have changed, other proposals may have been stored, or the
 * feedback may have been sent. What counts is the feedback at arrival, never
 * at the request.
 *
 * Three parts make the behavior: the points (the interviewer's judgement),
 * the proposals (the AI's, one per question) and the sent feedback, which
 * closes both. The laws, from decision 13 by Paolo Bernardini (GitHub
 * violabg), 2026-12-12 (next-steps/PERMISSIONS_DECISIONS.md): "Individual
 * score per assigned interviewer, AI evaluation available to each, editable
 * until their own submission", decision 11 ("Own feedback: assigned only
 * (admin only if assigned)"), and the decisions of 2026-12-24.
 *
 * Points: for every save, it is accepted only from an enabled member of the
 * session's panel whose own feedback is open and not sent, when the session
 * has an exercise the candidate delivered, and every scored question is an
 * answered, non-codebase question of that exercise; then the feedback holds
 * the given points, the proposal's where none is given, a multiple-choice
 * answer 10 when right and 0 when wrong whatever was sent, and a 0-100 total
 * only when every answered question has points. A proposal that arrives fills
 * the missing points and never changes the given ones.
 *
 * Proposals: for every group of answers asked together, whatever the order
 * of arrival, each proposal that succeeds is kept in the feedback of who
 * asked; a failed one changes nothing; one that arrives after the feedback
 * is sent is dropped. No save changes a proposal, and no text sent with the
 * points is kept.
 *
 * How the oracle knows. The model keeps each feedback's points, total and
 * proposals as plain values. The driver runs the real service and the real
 * action on the in-memory database (tests/mocks/memory-prisma.ts) with the
 * AI held back: it starts a whole group, then lets the AI answer in the
 * history's order, sending the feedback between two answers when the history
 * says so, and reads back every feedback and the evaluation after every step.
 *
 * Limits: two proposals never write in the same instant, since the in-memory
 * database has no row locks; the points range (0-10) is checked by the
 * action's schema; who reads the points and the proposals of others follows
 * the feedback visibility rule, judged by the visibility oracle.
 */
import { oracleProperty, differs, pass, violation } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import fc from "fast-check";
import { describe, vi } from "vitest";
import { memoryPrisma } from "../../mocks/memory-prisma";
import { checkProjectedReads, projectedReads } from "../../mocks/projected-reads";

vi.mock("@/lib/db", async () => ({
  db: (await import("../../mocks/memory-prisma")).memoryPrisma.db,
}));

/** The AI held back: each call waits until the driver answers it */
type AiCall = { prompt: string; answer: (value: unknown) => void; fail: (error: Error) => void };
const ai = vi.hoisted(() => ({ calls: [] as AiCall[] }));
vi.mock("@/lib/services/ai/generate", () => ({
  generateStructured: ({ prompt }: { prompt: string }) =>
    new Promise((answer, fail) => ai.calls.push({ prompt, answer, fail })),
}));

import { evaluateExerciseAttemptAnswerAction } from "@/lib/actions/evaluations";
import { requireUser } from "@/lib/auth-server";
import { CONDUCTOR_MESSAGE } from "@/lib/services/access";
import {
  EXERCISE_NOT_DELIVERED_MESSAGE,
  INVALID_CHOICE_MESSAGE,
  INVALID_SCORED_QUESTION_MESSAGE,
  NO_EXERCISE_MESSAGE,
  SCORES_NOT_OPEN_MESSAGE,
  SCORES_SENT_MESSAGE,
  saveExerciseScores,
} from "@/lib/services/exercise-scores";
import { UserError } from "@/lib/services/user-error";
import type { DbClient } from "@/lib/services/applications";

const AUTHORITY =
  'Decision 13 by Paolo Bernardini (GitHub violabg), 2026-12-12, next-steps/PERMISSIONS_DECISIONS.md: "Individual score per assigned interviewer, AI evaluation available to each, editable until their own submission." With decision 11: "Own feedback: assigned only (admin only if assigned)." Decisions by Paolo Bernardini (GitHub violabg), 2026-12-24: a proposal fills the points only where they are missing and never changes the given ones; the server keeps the proposal, the browser never writes it; every successful proposal of a group is kept whatever the order of arrival; a proposal that arrives after the feedback is sent is dropped.';

const SESSION_EXPIRED = "Sessione scaduta. Accedi di nuovo per continuare.";
const NOT_FOUND = "Sessione non trovata";
const NO_ATTEMPT = "Esercizio non trovato";
const NOT_IN_EXERCISE = "Domanda non trovata in questo esercizio";
const IS_CODEBASE = "Le domande di tipo Codebase si valutano manualmente nei riscontri";
const NOT_ANSWERED = "Questa domanda non ha una risposta";
const AI_FAILED = "L'AI non ha risposto";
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

/** Answers scored together with AI, in the order the AI answers; null: that answer fails. `sendAfter`: the feedback is sent after so many answers */
const GROUPS: { asked: [QuestionId, number | null][]; sendAfter?: number }[] = [
  { asked: [["open", 6], ["code", 3]] },
  { asked: [["code", 8], ["open", null]] },
  { asked: [["open", null], ["code", 5]] },
  { asked: [["open", 9], ["code", 2]], sendAfter: 1 },
  { asked: [["blank", 7], ["repo", 7], ["ghost", 7], ["open", 4]] },
  { asked: [["mc2", 9], ["open", 5]] },
  { asked: [["open", 9], ["open", 2]] },
  { asked: [["code", 10]] },
];

/** `kind` 0: the points `scores` are saved; 1: the group `scores` is scored with AI */
type Step = { kind: number; actor: number; session: number; scores: number };
type History = { steps: Step[] };
/** What a browser may send with the points: only the number counts */
type SentPoints = { score: number; strengths: string[]; weaknesses: string[] };
type Command = { actor: UserId; sessionId: string } & ({ kind: "save"; scores: Record<string, SentPoints> } | ({ kind: "ask" } & (typeof GROUPS)[number]));
type Plan = { history: History; commands: Command[] };

const sentPoints = (score: number): SentPoints => ({ score, strengths: ["Testo del browser"], weaknesses: [] });
type Proposal = { score: number; evaluation: string; strengths: string[]; weaknesses: string[] };
const proposal = (question: string, score: number): Proposal => ({ score, evaluation: `Commento ${question} ${score}`, strengths: [`Bene ${score}`], weaknesses: [`Manca ${score}`] });

const resolve = (history: History): Plan => ({
  history,
  commands: history.steps.map((s) => {
    const who = { actor: ACTORS[s.actor]!, sessionId: SESSION_IDS[s.session] ?? "missing" };
    return s.kind === 1
      ? { ...who, kind: "ask", ...GROUPS[s.scores]! }
      : { ...who, kind: "save", scores: Object.fromEntries(Object.entries(SCORE_SETS[s.scores]!).map(([id, score]) => [id, sentPoints(score!)])) };
  }),
});

const st = (actor: UserId, session: number, scores: number): Step => ({ kind: 0, actor: ACTORS.indexOf(actor), session, scores });
const ask = (actor: UserId, session: number, group: number): Step => ({ ...st(actor, session, group), kind: 1 });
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
  {
    name: "proposals beside the points",
    enters: ["proposals kept", "missing points filled by a proposal", "given points kept beside a proposal", "points corrected after a proposal", "a proposal replaced", "a proposal of a choice"],
    build: (): History => ({ steps: [ask("ada", 0, 0), ask("ivo", 0, 0), st("ivo", 0, 2), ask("ivo", 0, 6), st("ivo", 0, 1), st("ivo", 0, 6), ask("ivo", 0, 5)] }),
  },
  {
    name: "a group with failures",
    enters: ["one failure among proposals", "a choice not judged beside a proposal"],
    build: (): History => ({ steps: [ask("ivo", 0, 1), ask("ivo", 0, 2), ask("ada", 0, 4), ask("luca", 4, 1), ask("luca", 4, 0)] }),
  },
  {
    name: "sent while the AI answers",
    enters: ["a proposal after the feedback is sent"],
    build: (): History => ({ steps: [ask("ivo", 0, 3), ask("ivo", 0, 7), st("ivo", 0, 1)] }),
  },
  {
    name: "sent after a refused scoring",
    enters: ["scoring refused", "refused: feedback sent"],
    build: (): History => ({ steps: [ask("ivo", 2, 3), st("ivo", 2, 0)] }),
  },
  {
    name: "scoring refused",
    enters: ["scoring refused"],
    build: (): History => ({ steps: [ask("olga", 0, 0), ask("luca", 0, 0), ask("ivo", 1, 0), ask("ivo", 2, 0), ask("ivo", 3, 0), ask("bina", 0, 0), ask("ada", 2, 0), ask("ivo", 6, 0)] }),
  },
];

const histories = {
  arbitrary: fc.record({
    steps: fc.array(fc.record({ kind: fc.nat(1), actor: fc.nat(ACTORS.length - 1), session: fc.nat(SESSION_IDS.length), scores: fc.nat(SCORE_SETS.length - 1) }), { minLength: 1, maxLength: 8 }),
  }),
  states: [...new Set(constructed.flatMap((c) => c.enters))],
  runs: 80,
  fixedSeeds: [20261213],
  constructed,
};

// ---------------------------------------------------------------- model

type Points = { scores: Record<string, unknown> | null; total: number | null; proposals: Record<string, Proposal> | null };
type Tables = { feedbacks: Record<string, Points>; evaluation: string | null };
type Answered = { success: boolean; error?: string; proposal?: Proposal };
type StepExpected = { accepted: boolean; error?: string; refs?: Record<string, string>; answers?: Answered[]; aiCalls?: number; tables: Tables };
type Expected = { steps: StepExpected[]; states: string[] };

const feedbackId = (session: SessionId, user: UserId) => `${session}-${user}`;
const FEEDBACK_IDS = SESSION_IDS.filter(started).flatMap((id) => SESSIONS[id].panel.map((u) => feedbackId(id, u)));
/** Points stored before the history: a sent feedback's, and a draft's saved when texts still came with the points */
const seededPoints = (id: string): Points => {
  const [session, user] = id.split("-") as [SessionId, UserId];
  const stored = SESSIONS[session].sent.includes(user) || id === "s1-ada";
  return { scores: stored ? { open: { score: 4, strengths: [], weaknesses: ["Incompleto"] } } : null, total: null, proposals: null };
};

const answered = (session: SessionId) => SESSIONS[session].questions.filter((id) => questionOf(id)!.answer !== undefined && questionOf(id)!.type !== "codebase");

/** The feedback's points: the given ones, a choice as it is right or wrong, the proposal's where none is given */
function pointsFrom(session: SessionId, given: Record<string, { score: number }>, proposals: Record<string, Proposal>): Pick<Points, "scores" | "total"> {
  const values = answered(session).flatMap((q): [string, number][] => {
    const score = questionOf(q)!.type === "multiple_choice" ? choicePoints(q) : (given[q]?.score ?? proposals[q]?.score ?? null);
    return score === null ? [] : [[q, score]];
  });
  const complete = values.length === answered(session).length && values.length > 0;
  return {
    scores: Object.fromEntries(values.map(([q, score]) => [q, { score }])),
    total: complete ? Math.round((values.reduce((sum, [, score]) => sum + score, 0) / (values.length * 10)) * 100) : null,
  };
}

function model(plan: Plan): Expected {
  const tables: Tables = { feedbacks: Object.fromEntries(FEEDBACK_IDS.map((id) => [id, seededPoints(id)])), evaluation: "ev1" };
  const sent = new Set(SESSION_IDS.flatMap((id) => SESSIONS[id].sent.map((u) => feedbackId(id, u))));
  const states = new Set<string>();

  /** Why this user cannot score this session now, with the state it is */
  const closed = (c: Command): [string, string] | undefined => {
    const id = c.sessionId as SessionId;
    const session = SESSIONS[id];
    const user = USERS[c.actor];
    if (!session) return [NOT_FOUND, "refused: unknown session"];
    if (user.banned) return [SESSION_EXPIRED, "refused: disabled user"];
    if (!session.panel.includes(c.actor)) {
      return user.actor === "admin" ? [NOT_ON_PANEL, "refused: admin not on the panel"] : [CONDUCTOR_MESSAGE, "refused: not on the panel"];
    }
    if (!started(id)) return [SCORES_NOT_OPEN_MESSAGE, "refused: session not started"];
    if (sent.has(feedbackId(id, c.actor))) return [SCORES_SENT_MESSAGE, "refused: feedback sent"];
    if (!session.attempt) return [NO_EXERCISE_MESSAGE, "refused: no exercise"];
    if (session.attempt !== "completed") return [EXERCISE_NOT_DELIVERED_MESSAGE, "refused: exercise not delivered"];
    return undefined;
  };

  const save = (c: Command & { kind: "save" }): Omit<StepExpected, "tables"> => {
    const refused = closed(c);
    if (refused) {
      states.add(refused[1]);
      return { accepted: false, error: refused[0] };
    }
    const id = c.sessionId as SessionId;
    const given = Object.keys(c.scores) as QuestionId[];
    const evaluable = answered(id);
    const wrong = given.find((q) => !evaluable.includes(q));
    if (wrong) {
      states.add(!SESSIONS[id].questions.includes(wrong) ? "refused: unknown question" : questionOf(wrong)!.type === "codebase" ? "refused: codebase question" : "refused: unanswered question");
      return { accepted: false, error: INVALID_SCORED_QUESTION_MESSAGE };
    }
    if (evaluable.some((q) => questionOf(q)!.type === "multiple_choice" && choicePoints(q) === null)) {
      states.add("refused: choice not judged");
      return { accepted: false, error: INVALID_CHOICE_MESSAGE };
    }
    const own = tables.feedbacks[feedbackId(id, c.actor)]!;
    const next = pointsFrom(id, c.scores, own.proposals ?? {});
    states.add("points saved");
    if (own.scores) states.add("points changed before sending");
    states.add(Object.keys(next.scores!).length === evaluable.length ? "total with every answer" : "no total while answers miss points");
    if (given.some((q) => questionOf(q)!.type === "multiple_choice")) states.add("choices scored by the answer");
    if (given.some((q) => own.proposals?.[q] && own.proposals[q].score !== c.scores[q]!.score)) states.add("points corrected after a proposal");
    if (given.length === 0) states.add("nothing scored");
    if (evaluable.length === 0) states.add("nothing to score");
    if (USERS[c.actor].actor === "admin") states.add("admin on the panel saves");
    Object.assign(own, next);
    return { accepted: true, refs: { applicationId: "app1", candidateId: "c1", positionId: "pos1", sessionId: id, applicationPhaseId: "ap1" } };
  };

  const askAi = (c: Command & { kind: "ask" }): Omit<StepExpected, "tables"> => {
    const id = c.sessionId as SessionId;
    const refusal = !SESSIONS[id]?.attempt ? NO_ATTEMPT : closed(c)?.[0];
    if (refusal) {
      states.add("scoring refused");
      // The feedback goes out on its own: a refused request does not stop it
      if (c.sendAfter !== undefined) sent.add(feedbackId(id, c.actor));
      return { accepted: true, answers: c.asked.map(() => ({ success: false, error: refusal })), aiCalls: 0 };
    }
    const own = tables.feedbacks[feedbackId(id, c.actor)]!;
    const refusalOf = (q: QuestionId) =>
      !SESSIONS[id].questions.includes(q) ? NOT_IN_EXERCISE : questionOf(q)!.type === "codebase" ? IS_CODEBASE : !answered(id).includes(q) ? NOT_ANSWERED : undefined;
    let sentNow = false;
    let kept = 0;
    let failed = 0;
    const answers = c.asked.map(([q, score], i): Answered => {
      if (i === c.sendAfter) sentNow = true;
      const error = refusalOf(q) ?? (score === null ? AI_FAILED : sentNow ? SCORES_SENT_MESSAGE : undefined);
      if (error) {
        if (error === AI_FAILED) failed++;
        if (error === SCORES_SENT_MESSAGE) states.add("a proposal after the feedback is sent");
        return { success: false, error };
      }
      const given = (own.scores ?? {}) as Record<string, { score: number }>;
      if (questionOf(q)!.type === "multiple_choice") states.add("a proposal of a choice");
      else states.add(given[q] ? "given points kept beside a proposal" : "missing points filled by a proposal");
      if (own.proposals?.[q]) states.add("a proposal replaced");
      if (answered(id).some((a) => questionOf(a)!.type === "multiple_choice" && choicePoints(a) === null)) states.add("a choice not judged beside a proposal");
      own.proposals = { ...own.proposals, [q]: proposal(q, score!) };
      Object.assign(own, pointsFrom(id, given, own.proposals));
      states.add("proposals kept");
      kept++;
      return { success: true, proposal: proposal(q, score!) };
    });
    if (kept > 0 && failed > 0) states.add("one failure among proposals");
    if (sentNow) sent.add(feedbackId(id, c.actor));
    return { accepted: true, answers, aiCalls: c.asked.filter(([q]) => !refusalOf(q)).length };
  };

  const steps = plan.commands.map((c) => ({ ...(c.kind === "save" ? save(c) : askAi(c)), tables: structuredClone(tables) }));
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
      const sent = SESSIONS[id.split("-")[0] as SessionId].sent.includes(id.split("-")[1] as UserId);
      return { id, sessionId: id.split("-")[0], interviewerId: id.split("-")[1], status: sent ? "submitted" : "draft", notes: null, exerciseOutcome: null, practicalInfo: null, exerciseScores: points.scores, exerciseScore: points.total, exerciseProposals: null, submittedAt: sent ? new Date(5) : null, createdAt: new Date(0) };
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
        return [id, { scores: (row.exerciseScores ?? null) as Points["scores"], total: (row.exerciseScore ?? null) as number | null, proposals: (row.exerciseProposals ?? null) as Points["proposals"] }];
      }),
    ),
    evaluation: ((db.evaluation ?? []).find((e) => e.exerciseAttemptId === "at-s1")?.id as string | undefined) ?? null,
  };
}

type StepObserved = Omit<StepExpected, "tables"> & { crash?: boolean; tables: Tables };

/** Scores the group with the real action: every answer asked at once, then answered by the AI in the group's order */
async function askGroup(c: Command & { kind: "ask" }): Promise<Omit<StepObserved, "tables">> {
  vi.mocked(requireUser).mockResolvedValue({ id: c.actor, actor: USERS[c.actor].actor, role: USERS[c.actor].actor === "admin" ? "admin" : "user" } as never);
  ai.calls.length = 0;
  let aiCalls = 0;
  const answers: Answered[] = [];
  const asked = c.asked.map(([q, score]) => {
    const request = { q, score, done: false, result: Promise.resolve<unknown>(undefined) };
    request.result = evaluateExerciseAttemptAnswerAction(`at-${c.sessionId}`, q).finally(() => (request.done = true));
    return request;
  });
  for (const [i, request] of asked.entries()) {
    const mine = () => ai.calls.findIndex((call) => call.prompt.includes(`Domanda ${request.q}`));
    // The request has reached the AI or has been refused: no clock, only its own work
    for (let turn = 0; mine() < 0 && !request.done; turn++) {
      if (turn > 500) throw new Error(`the scoring of ${request.q} neither reached the AI nor ended`);
      await new Promise((next) => setImmediate(next));
    }
    if (i === c.sendAfter) {
      await memoryPrisma.db.orm.public.SessionFeedback.where({ sessionId: c.sessionId, interviewerId: c.actor }).updateFirst({ status: "submitted" });
    }
    const at = mine();
    if (at >= 0) {
      aiCalls++;
      const [call] = ai.calls.splice(at, 1);
      if (request.score === null) call!.fail(new UserError(AI_FAILED));
      else call!.answer(proposal(request.q, request.score));
    }
    answers.push((await request.result) as Answered);
  }
  return { accepted: true, answers, aiCalls };
}

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  seed();
  for (const [i, c] of plan.commands.entries()) {
    let outcome: Omit<StepObserved, "tables">;
    try {
      outcome =
        c.kind === "ask"
          ? await askGroup(c)
          : {
              accepted: true,
              refs: await saveExerciseScores(
                memoryPrisma.db,
                { userId: c.actor, role: USERS[c.actor].actor === "admin" ? "admin" : "user" },
                { sessionId: c.sessionId, scores: structuredClone(c.scores) },
              ),
            };
    } catch (error) {
      outcome = { accepted: false, error: String((error as Error).message ?? error), crash: !(error instanceof UserError) };
    }
    observe(`step ${i}`, { ...outcome, tables: readTables() });
  }
}

const LAW = "exercise points";
const PROPOSALS = "AI proposals";

const each = (trace: ReadonlyArray<Observation>, expected: Expected, law: string, compare: (at: string, seen: StepObserved, want: StepExpected) => Verdict | undefined): Verdict => {
  for (const o of trace) {
    const seen = o.value as StepObserved;
    if (seen.crash) return violation(o.checkpoint, `crashed: ${seen.error}`, law);
    const verdict = compare(o.checkpoint, seen, expected.steps[Number(o.checkpoint.slice(5))]!);
    if (verdict) return verdict;
  }
  return pass;
};
const partOf = <K extends keyof Points>(tables: Tables, ...keys: K[]) =>
  Object.fromEntries(Object.entries(tables.feedbacks).map(([id, points]) => [id, Object.fromEntries(keys.map((key) => [key, points[key]]))]));

const checkPoints = (_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict =>
  each(trace, expected, LAW, (at, seen, want) =>
    differs(`${at} accepted`, LAW, seen.accepted, want.accepted) ??
    differs(`${at} error`, LAW, seen.error, want.error) ??
    differs(`${at} refs`, LAW, seen.refs, want.refs) ??
    differs(`${at} feedback points`, LAW, partOf(seen.tables, "scores", "total"), partOf(want.tables, "scores", "total")) ??
    differs(`${at} final evaluation`, LAW, seen.tables.evaluation, want.tables.evaluation));

const checkProposals = (_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict =>
  each(trace, expected, PROPOSALS, (at, seen, want) =>
    differs(`${at} answers`, PROPOSALS, seen.answers, want.answers) ??
    differs(`${at} AI calls`, PROPOSALS, seen.aiCalls, want.aiCalls) ??
    differs(`${at} proposals`, PROPOSALS, partOf(seen.tables, "proposals"), partOf(want.tables, "proposals")));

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
        "For every save of exercise points: accepted only from an enabled member of the session's panel whose own feedback is open and not sent, when the session has an exercise the candidate delivered and every scored question is an answered, non-codebase question of it; then the user's own feedback holds the given points, the AI proposal's where none is given, a multiple-choice answer 10 when right and 0 when wrong whatever was sent, and a 0-100 total (points over 10 per answered question, rounded) only when every answered question has points; other feedbacks and the final evaluation unchanged, and it returns the ids the action refreshes (application, candidate, position, session, phase); refused, nothing changes. For every AI proposal that arrives, it fills the points only where they are missing and never changes the given ones.",
      authority: AUTHORITY,
      limits: "The 0-10 range of a point is checked by the action's schema; who reads others' points follows the feedback visibility rule, judged by the visibility oracle.",
    },
    check: checkPoints,
    calibrations: [
      {
        name: "the sent choice points kept",
        law: LAW,
        history: { constructed: "points saved and changed" },
        corrupt: (trace) => editStep(trace, 2, (seen) => {
          seen.tables.feedbacks["s1-ada"]!.scores!.mc1 = { score: 0 };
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
      {
        name: "a proposal over the given points",
        law: LAW,
        history: { constructed: "proposals beside the points" },
        corrupt: (trace) => editStep(trace, 3, (seen) => {
          seen.tables.feedbacks["s1-ivo"]!.scores!.open = { score: 2 };
          return seen;
        }),
      },
    ],
  });

  oracleProperty({
    owns: ["lib/services/exercise-scores.ts", "lib/services/exercise-attempt-evaluation.ts#proposeAnswerScore"],
    id: "exercise-scores/proposals",
    histories,
    resolve,
    model,
    reached: (_plan: Plan, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states,
    driver,
    law: {
      statement:
        "For every group of answers scored with AI together, whatever the order the AI answers in, each proposal that succeeds is returned and kept in the feedback of who asked, replacing only the same question's; one that fails, or arrives after that feedback is sent, changes nothing; a refused request never reaches the AI; no save of points changes a proposal or keeps a text sent with the points.",
      authority: AUTHORITY,
      limits: "Two proposals never write in the same instant: the in-memory database has no row locks. Who reads a colleague's proposals is the visibility oracle's.",
    },
    check: checkProposals,
    calibrations: [
      {
        name: "a proposal lost to the next one",
        law: PROPOSALS,
        history: { constructed: "proposals beside the points" },
        corrupt: (trace) => editStep(trace, 0, (seen) => {
          delete seen.tables.feedbacks["s1-ada"]!.proposals!.open;
          return seen;
        }),
      },
      {
        name: "a proposal kept after sending",
        law: PROPOSALS,
        history: { constructed: "sent while the AI answers" },
        corrupt: (trace) => editStep(trace, 0, (seen) => {
          seen.tables.feedbacks["s1-ivo"]!.proposals!.code = proposal("code", 2);
          return seen;
        }),
      },
      {
        name: "a save that changes a proposal",
        law: PROPOSALS,
        history: { constructed: "proposals beside the points" },
        corrupt: (trace) => editStep(trace, 2, (seen) => {
          seen.tables.feedbacks["s1-ivo"]!.proposals!.open!.strengths = ["Testo del browser"];
          return seen;
        }),
      },
    ],
  });
});

describe("reads of exercise-scores", () => {
  oracleProperty({
    owns: [
      "lib/services/exercise-scores.ts",
    ],
    ...projectedReads({
      id: "exercise-scores/projected-reads",
      histories,
      resolve,
      driver,
      wholeRows: { "lib/services/exercise-attempt-evaluation.ts#proposeAnswerScore: exerciseAttempt.findUnique > exercise > exerciseQuestions > question": "the AI reads the whole question" },
    }),
    check: checkProjectedReads,
  });
});
