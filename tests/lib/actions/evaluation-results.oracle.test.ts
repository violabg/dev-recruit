/**
 * This oracle owns what the AI scoring of an exercise returns after the panel
 * guard, `evaluateExerciseAttemptAnswerAction`, and the percentage of a set of
 * points, `computeExerciseScore`. The conductors oracle covers who may call.
 *
 * ```ts
 * evaluateExerciseAttemptAnswerAction("att", "open")  // → the AI's proposal, kept in the caller's own feedback
 * evaluateExerciseAttemptAnswerAction("att", "empty") // → refused: "Questa domanda non ha una risposta", no AI call
 * computeExerciseScore([{ score: 7 }, { score: 10 }]) // → 85
 * ```
 *
 * The evaluator is fixed, so the driver can observe the evidence it was given:
 * the question and the answer stored on the server, never text from the
 * caller. The AI is asked only while its proposal can be used: once the
 * exercise is delivered and until the caller sends their feedback. The points
 * a proposal fills are the exercise-scores oracle's.
 */
import { differs, oracleProperty, pass, type Observation } from "@tanstack/oracles";
import { updateTag } from "next/cache";
import { vi } from "vitest";
import { memoryPrisma } from "../../mocks/memory-prisma";
import { requireUser } from "@/lib/auth-server";
import { evaluateExerciseAttemptAnswerAction } from "@/lib/actions/evaluations";
import { computeExerciseScore } from "@/lib/services/exercise-scores";
import { evaluationResultSchema } from "@/lib/schemas";
import { ANSWER_EVALUATION_SYSTEM_PROMPT } from "@/lib/services/ai/evaluation-prompts";
vi.mock("@/lib/db", async () => ({ db: (await import("../../mocks/memory-prisma")).memoryPrisma.db }));
const mocks = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock("@/lib/services/ai/generate", () => ({ generateStructured: mocks.generate }));

const marks = { score: 7, strengths: ["precise"], weaknesses: ["brief"], evaluation: "Good" };
/** The question asked for, and whether the attempt has any answers stored */
const histories = ["open", "missing", "repo", "empty", "no answers", "not delivered", "feedback sent", "not started"] as const;
type History = (typeof histories)[number];
const errors: Partial<Record<History, string>> = {
  missing: "Domanda non trovata in questo esercizio",
  repo: "Le domande di tipo Codebase si valutano manualmente nei riscontri",
  empty: "Questa domanda non ha una risposta",
  "no answers": "Questa domanda non ha una risposta",
  "not delivered": "Attendi la consegna dell’esercizio.",
  "feedback sent": "Hai già inviato il riscontro: i tuoi punti non cambiano più",
  "not started": "I punti si registrano dopo l’inizio della sessione",
};
/** The question each history asks for */
const questionOf = (h: History) => (["missing", "repo", "empty"].includes(h) ? h : "open");

function seed(h: History) {
  const types = { choice: "multiple_choice", open: "open_question", repo: "codebase", empty: "open_question" };
  memoryPrisma.load({
    user: [{ id: "panel", actor: "interviewer", emailVerified: true, banned: false }],
    candidate: [{ id: "c", firstName: "Ada", lastName: "Rossi" }],
    position: [{ id: "p", ownerId: "other", status: "open" }],
    positionPhase: [{ id: "f", positionId: "p", order: 1 }],
    application: [{ id: "a", candidateId: "c", positionId: "p", stage: "in_phases" }],
    applicationPhase: [{ id: "ap", applicationId: "a", positionPhaseId: "f", status: "awaiting_decision" }],
    phaseSession: [{ id: "s", applicationPhaseId: "ap", status: "completed" }],
    sessionInterviewer: [{ sessionId: "s", userId: "panel" }],
    sessionFeedback: [
      { id: "colleague", sessionId: "s", interviewerId: "other", status: "draft", exerciseScores: null, exerciseProposals: null },
      ...(h === "not started" ? [] : [{ id: "own", sessionId: "s", interviewerId: "panel", status: h === "feedback sent" ? "submitted" : "draft", exerciseScores: null, exerciseProposals: null }]),
    ],
    exercise: [{ id: "ex", title: "Technical" }],
    exerciseQuestion: Object.keys(types).map((questionId, order) => ({ exerciseId: "ex", questionId, order })),
    question: Object.entries(types).map(([id, type]) => ({
      id,
      type,
      question: "Prompt-" + id,
      options: id === "choice" ? ["A", "B"] : [],
      correctAnswer: id === "choice" ? 1 : null,
      keywords: [],
    })),
    exerciseAttempt: [
      { id: "different", exerciseId: "ex", phaseSessionId: "other", status: "completed", answers: { open: "OtherAnswer", empty: "OtherAnswer" } },
      { id: "att", exerciseId: "ex", phaseSessionId: "s", status: h === "not delivered" ? "in_progress" : "completed", answers: h === "no answers" ? null : { open: "StoredAnswer", repo: "ignored", choice: 1 } },
    ],
  });
}

const model = (h: History) => ({
  result: errors[h] ? { success: false, error: errors[h] } : { success: true, proposal: marks },
  ai: errors[h] ? [] : [{ task: "evaluation", temperature: 0, seed: 42, contract: true, question: true, answer: true }],
  // Refused, nothing changes; accepted, the proposal is in the caller's feedback alone
  proposals: errors[h] ? [] : [{ feedback: "own", proposals: { open: marks } }],
  changed: !errors[h],
  // A page read after an accepted call shows the proposal
  refreshed: errors[h] ? [] : ["session-feedbacks"],
});

async function driver(h: History, observe: (checkpoint: string, value: unknown) => void) {
  seed(h);
  memoryPrisma.clearReads();
  vi.mocked(requireUser).mockResolvedValue({ id: "panel", actor: "interviewer", role: "user" } as never);
  mocks.generate.mockReset().mockResolvedValue(marks);
  vi.mocked(updateTag).mockClear();
  const before = JSON.stringify(memoryPrisma.snapshot());
  const result = await evaluateExerciseAttemptAnswerAction("att", questionOf(h));
  observe("result", {
    result,
    ai: mocks.generate.mock.calls.map(([call]) => ({
      task: call.task,
      temperature: call.temperature,
      seed: call.seed,
      contract: call.system === ANSWER_EVALUATION_SYSTEM_PROMPT && call.schema === evaluationResultSchema,
      question: String(call.prompt).includes("Prompt-open"),
      answer: String(call.prompt).includes("StoredAnswer"),
    })),
    proposals: (memoryPrisma.snapshot().sessionFeedback ?? []).flatMap((f) => (f.exerciseProposals ? [{ feedback: f.id, proposals: f.exerciseProposals }] : [])),
    changed: JSON.stringify(memoryPrisma.snapshot()) !== before,
    refreshed: vi.mocked(updateTag).mock.calls.map(([tag]) => tag),
  });
  // The evaluator consumes the full question; every other read needs only selected fields
  observe("whole reads", memoryPrisma.reads().filter((r) => r.whole && !r.read.endsWith(" > question")).map((r) => r.read));
}

const authority =
  "Paolo Bernardini (GitHub violabg), 2026-12-13. Exercise evaluation service and action contracts. Decisions by Paolo Bernardini (GitHub violabg), 2026-12-24: the AI is asked only for a delivered exercise and until the caller's feedback is sent; the server keeps the score, the comment, the strengths and the weaknesses in the caller's own feedback.";
oracleProperty({
  id: "evaluation/results",
  histories,
  owns: [
    "lib/actions/evaluations.ts#evaluateExerciseAttemptAnswerAction",
    "lib/services/exercise-attempt-evaluation.ts#proposeAnswerScore",
  ],
  law: {
    statement:
      "For every authorized request the action scores the stored answer to the requested question of the exercise, with the configured AI settings, returns the AI's proposal (score out of ten, comment, strengths, weaknesses) and keeps it in the caller's own feedback alone, where the next read finds it; a question outside the exercise, a codebase question, one without an answer, an exercise not delivered, a feedback already sent or not open yet is refused before any AI call, and nothing is written.",
    authority,
    limits: "One panel member. AI output is fixed. Check prompt facts, not wording.",
  },
  model,
  driver,
  check: (_h: History, trace: readonly Observation[], expected: ReturnType<typeof model>) =>
    differs("result", "results", trace[0]?.value, expected) ?? differs("whole reads", "results", trace[1]?.value, []) ?? pass,
  calibrations: [
    {
      name: "an answer sent by the caller",
      law: "results",
      history: { enumerated: 0 },
      corrupt: (trace) => trace.map((o) => (o.checkpoint === "result" ? { ...o, value: { ...(o.value as ReturnType<typeof model>), ai: [{ ...model("open").ai[0], answer: false }] } } : o)),
    },
    {
      name: "a proposal kept in a colleague's feedback",
      law: "results",
      history: { enumerated: 0 },
      corrupt: (trace) => trace.map((o) => (o.checkpoint === "result" ? { ...o, value: { ...(o.value as ReturnType<typeof model>), proposals: [{ feedback: "colleague", proposals: { open: marks } }] } } : o)),
    },
    {
      name: "a proposal the next read misses",
      law: "results",
      history: { enumerated: 0 },
      corrupt: (trace) => trace.map((o) => (o.checkpoint === "result" ? { ...o, value: { ...(o.value as ReturnType<typeof model>), refreshed: [] } } : o)),
    },
    {
      name: "a refusal after the AI ran",
      law: "results",
      history: { enumerated: 3 },
      corrupt: (trace) => trace.map((o) => (o.checkpoint === "result" ? { ...o, value: { ...(o.value as ReturnType<typeof model>), ai: model("open").ai } } : o)),
    },
  ],
});
oracleProperty({
  id: "evaluation/percentage",
  histories: [[], [0], [10], [7, 10], [2, 3, 3], [2, 3, 4, 4]],
  owns: ["lib/services/exercise-scores.ts#computeExerciseScore"],
  law: {
    statement: "For every set of marks out of ten return the nearest whole percentage, zero for no marks.",
    authority,
    limits: "Marks within the validated range.",
  },
  model: (marks: number[]) =>
    marks.length ? Math.floor(marks.reduce((sum, m) => sum + 10 * m, 0) / marks.length + 0.5) : 0,
  driver: (marks: number[], observe: (k: string, v: unknown) => void) =>
    observe("percentage", computeExerciseScore(marks.map((score) => ({ score })))),
  check: (_h: number[], t: readonly Observation[], model: unknown) =>
    differs("percentage", "percentage", t[0]?.value, model) ?? pass,
  calibrations: [
    {
      name: "raw points",
      law: "percentage",
      history: { enumerated: 3 },
      corrupt: (trace) => trace.map((o) => ({ ...o, value: 17 })),
    },
  ],
});
