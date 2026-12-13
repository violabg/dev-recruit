/**
 * Results of the three exercise actions after the panel guard. A fixed
 * evaluator makes the stored evidence, arguments and percentages observable.
 * Score "open" → 7/10, complete with a correct choice → 85%, recalculate
 * → only the per-answer detail changes. The conductors oracle covers access.
 */
import { differs, oracleProperty, pass, type Observation } from "@tanstack/oracles";
import { vi } from "vitest";
import { memoryPrisma } from "../../mocks/memory-prisma";
import { requireUser } from "@/lib/auth-server";
import {
  evaluateExerciseAttemptAnswerAction as score,
  completeExerciseAttemptEvaluationAction as complete,
  recalculateAnswerEvaluationsAction as recalc,
} from "@/lib/actions/evaluations";
import { computeExerciseScore } from "@/lib/services/exercise-attempt-evaluation";
import { evaluationResultSchema, overallEvaluationSchema } from "@/lib/schemas";
import { ANSWER_EVALUATION_SYSTEM_PROMPT, OVERALL_EVALUATION_SYSTEM_PROMPT } from "@/lib/services/ai/evaluation-prompts";
vi.mock("@/lib/prisma", async () => ({ default: (await import("../../mocks/memory-prisma")).memoryPrisma.client }));
const mocks = vi.hoisted(() => ({ generate: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/services/ai/generate", () => ({ generateStructured: mocks.generate }));
vi.mock("@/lib/utils/cache-utils", () => ({ invalidateEvaluationCache: mocks.refresh }));
const single = { score: 7, strengths: ["precise"], weaknesses: ["brief"] };
const overall = {
  evaluation: "Review",
  strengths: ["clear"],
  weaknesses: ["short"],
  recommendation: "Proceed",
  fitScore: 76,
};
const detail = { ...single, evaluation: "Good" };
const stored = {
  id: "saved",
  exerciseAttemptId: "att",
  exerciseScore: 91,
  fitScore: 9,
  evaluation: "Previous",
  answerEvaluations: null,
  createdBy: "other",
};
const errors: Record<string, string> = {
  "score-missing": "Domanda non trovata in questo esercizio",
  "score-repo": "Le domande di tipo Codebase si valutano manualmente nei riscontri",
  "score-empty": "Il candidato non ha risposto a questa domanda",
  "score-null": "Il candidato non ha risposto a questa domanda",
  "complete-duplicate": "Esiste già una valutazione per questo esercizio",
  "complete-empty": "Nessuna risposta valutata",
  "complete-extra": "La valutazione contiene domande non valide",
  "complete-repo": "La valutazione contiene domande non valide",
  "complete-running": "Attendi la consegna dell’esercizio.",
  "complete-partial": "Valuta tutte le risposte prima di completare.",
  "complete-invalid": "Risposta a scelta multipla non valida",
  "recalc-missing": "Valutazione non trovata",
  "recalc-empty": "Nessuna risposta valutata",
  "recalc-extra": "Una o più domande non hanno una risposta",
  "recalc-repo": "Una o più domande non hanno una risposta",
};
const histories = [
  "score-open",
  "complete-correct",
  "complete-wrong",
  "complete-single",
  "recalc-open",
  ...Object.keys(errors),
];
function seed(h: string) {
  const evaluated = h === "complete-duplicate" || (h.startsWith("recalc") && h !== "recalc-missing");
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
    exercise: [{ id: "ex", title: "Technical" }],
    exerciseQuestion: Object.keys(types)
      .map((questionId, order) => ({ exerciseId: "ex", questionId, order }))
      .reverse(),
    question: Object.entries(types).map(([id, type]) => ({
      id,
      type,
      question: "Prompt-" + id,
      options: id === "choice" ? ["A", "B"] : [],
      correctAnswer: id === "choice" ? 1 : null,
      keywords: [],
    })),
    exerciseAttempt: [
      { id: "different", exerciseId: "ex", phaseSessionId: "other", status: "completed", answers: null },
      {
        id: "att",
        exerciseId: "ex",
        phaseSessionId: "s",
        status: h === "complete-running" ? "in_progress" : "completed",
        answers:
          h === "score-null"
            ? null
            : {
                open: "StoredAnswer",
                repo: "ignored",
                choice: h === "complete-single" ? null : h === "complete-wrong" ? 0 : h === "complete-invalid" ? 5 : 1,
              },
      },
    ],
    evaluation: [{ ...stored, id: "unrelated", exerciseAttemptId: "different" }, ...(evaluated ? [{ ...stored }] : [])],
  });
}
function expected(h: string) {
  const error = errors[h];
  const base = { refresh: [] as object[], ai: [] as object[], write: null as object | null };
  if (error) return { ...base, result: { success: false, error } };
  if (h === "score-open")
    return {
      ...base,
      result: { success: true, evaluation: { ...detail, maxScore: 10 } },
      ai: [{ task: "evaluation", temperature: 0, seed: 42, contract: true, content: true }],
    };
  const update = h === "recalc-open";
  const evaluationId = update ? "saved" : "new";
  const refresh = [{ evaluationId, exerciseAttemptId: "att" }];
  if (update)
    return {
      ...base,
      refresh,
      result: { success: true, evaluationId, answerEvaluations: { open: single } },
      write: { ...stored, answerEvaluations: { open: single } },
    };
  const exerciseScore = h === "complete-correct" ? 85 : h === "complete-wrong" ? 35 : 70;
  const choice = { score: h === "complete-correct" ? 10 : 0, strengths: [], weaknesses: [] };
  return {
    refresh,
    ai: [{ task: "overall_evaluation", temperature: 0, seed: 42, contract: true, content: true }],
    result: { success: true, evaluationId, overall, exerciseScore },
    write: {
      id: "new",
      exerciseAttemptId: "att",
      createdBy: "panel",
      title: "Technical",
      ...overall,
      fitScore: 8,
      exerciseScore,
      answerEvaluations: h === "complete-single" ? { open: single } : { open: single, choice },
    },
  };
}
async function run(h: string) {
  seed(h);
  memoryPrisma.clearReads();
  vi.mocked(requireUser).mockResolvedValue({ id: "panel", actor: "interviewer", role: "user" } as never);
  mocks.refresh.mockClear();
  mocks.generate.mockReset().mockResolvedValue(h.startsWith("score") ? detail : overall);
  const before = memoryPrisma.snapshot();
  const [action, kind] = h.split("-");
  const input: Record<string, typeof detail> = {};
  if (kind !== "empty") input.open = detail;
  if (action === "complete" && !["empty", "partial", "single"].includes(kind!)) input.choice = detail;
  if (kind === "extra" || kind === "repo") input[kind === "extra" ? "empty" : "repo"] = detail;
  const body = { exerciseAttemptId: "att", questionEvaluations: input };
  const result =
    action === "score"
      ? await score("att", kind === "null" ? "open" : kind!)
      : action === "complete"
        ? await complete(body)
        : await recalc(body);
  const after = memoryPrisma.snapshot();
  const row = after.evaluation?.[1];
  // The evaluator consumes full question records. Other reads need only selected fields.
  const excess = memoryPrisma.reads().filter((r) => r.whole && !r.read.endsWith(" > question"));
  if (excess.length) throw Error(JSON.stringify(excess));
  const normalize = (id: unknown) => (action === "complete" && typeof id === "string" && id === row?.id ? "new" : id);
  const normalized = (value: Record<string, unknown>) =>
    "evaluationId" in value ? { ...value, evaluationId: normalize(value.evaluationId) } : value;
  let write = null;
  if (JSON.stringify(before) !== JSON.stringify(after)) {
    if (
      !row ||
      after.evaluation?.length !== 2 ||
      JSON.stringify(after.evaluation[0]) !== JSON.stringify(before.evaluation?.[0]) ||
      JSON.stringify({ ...after, evaluation: before.evaluation }) !== JSON.stringify(before)
    )
      throw Error("unexpected write");
    const copy = { ...row };
    delete copy.updatedAt;
    write = { ...copy, id: normalize(copy.id) };
  }
  const ai = mocks.generate.mock.calls.map(([call]) => {
    const scoring = action === "score";
    const fragments = scoring
      ? ["Prompt-open", "StoredAnswer"]
      : [
          h === "complete-single" ? "1 questions out of 3" : "2 questions out of 3",
          h === "complete-single" ? "70%" : h === "complete-correct" ? "85%" : "35%",
          "precise",
          "brief",
        ];
    return {
      task: call.task,
      temperature: call.temperature,
      seed: call.seed,
      contract:
        call.system === (scoring ? ANSWER_EVALUATION_SYSTEM_PROMPT : OVERALL_EVALUATION_SYSTEM_PROMPT) &&
        call.schema === (scoring ? evaluationResultSchema : overallEvaluationSchema),
      content: fragments.every((f) => call.prompt.includes(f)),
    };
  });
  return { write, result: normalized(result), refresh: mocks.refresh.mock.calls.map(([v]) => normalized(v)), ai };
}
const authority = "Paolo Bernardini (GitHub violabg), 2026-12-13. Exercise evaluation service and action contracts.";
oracleProperty({
  id: "evaluation/results",
  histories,
  owns: [
    "lib/actions/evaluations.ts#evaluateExerciseAttemptAnswerAction",
    "lib/actions/evaluations.ts#completeExerciseAttemptEvaluationAction",
    "lib/actions/evaluations.ts#recalculateAnswerEvaluationsAction",
    "lib/services/exercise-attempt-evaluation.ts#evaluateExerciseAttemptAnswer",
    "lib/services/exercise-attempt-evaluation.ts#completeExerciseAttemptEvaluation",
    "lib/services/exercise-attempt-evaluation.ts#recalculateAnswerEvaluations",
  ],
  law: {
    statement:
      "For every authorized request score the requested stored answer with configured AI settings, complete only with all eligible answers and server-scored choices, store the correct author and results, recalculate only answer detail, return results and refresh written IDs. Invalid input leaves data unchanged.",
    authority,
    limits: "One panel member. AI output is fixed. Check prompt facts, not wording.",
  },
  model: expected,
  async driver(h: string, observe: (k: string, v: unknown) => void) {
    try {
      observe("result", await run(h));
    } catch (e) {
      observe("result", String(e));
    }
  },
  check: (_h: string, t: readonly Observation[], model: unknown) => differs("result", "results", t[0]?.value, model) ?? pass,
  calibrations: [
    {
      name: "missing refresh",
      law: "results",
      history: { enumerated: 1 },
      corrupt: (trace) => trace.map((o) => ({ ...o, value: { ...(o.value as object), refresh: [] } })),
    },
    {
      name: "invalid request wrote a row",
      law: "results",
      history: { enumerated: 6 },
      corrupt: (trace) => trace.map((o) => ({ ...o, value: { ...(o.value as object), write: stored } })),
    },
  ],
});
oracleProperty({
  id: "evaluation/percentage",
  histories: [[], [0], [10], [7, 10], [2, 3, 3], [2, 3, 4, 4]],
  owns: ["lib/services/exercise-attempt-evaluation.ts#computeExerciseScore"],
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
