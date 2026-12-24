/**
 * This oracle owns what the browser of a candidate receives when the exercise
 * link opens: the questions without their solutions and only once the
 * candidate has started, the practical step's material only once that step
 * has. Checked on the props the page sends to its client
 * component. It owns the page's content (app/recruiting/[token]/page.tsx) and
 * its read (lib/data/exercise-attempts.ts).
 *
 * ```ts
 * ExerciseAttemptPage({ params: { token } }) // → title, time limits and the number of questions, before the start
 * // → the questions, each with what it takes to answer it, once started
 * // → the repository or the archive, once "Inizia fase pratica" is pressed
 * // → never a right answer, a sample answer or a sample solution
 * // → nothing, when the session has ended or the attempt is cancelled
 * ExerciseAttemptPage({ params: { token: "unknown" } }) // → not found
 * ```
 *
 * Why does it matter what the page sends, when it shows none of it? Every prop
 * of a client component is in the source of the page. A question handed over
 * whole reads "Quale risposta?" on the screen and `"correctAnswer":1` in the
 * source; handed over with the start button, it can be read with the clock
 * still at zero. The practical step has a clock of its own: a repository
 * handed over with the questions can be cloned before it runs.
 *
 * The moving parts: the attempt is pending, started (it has a start time) or
 * closed (its session is over, or it was cancelled); a question is a browser
 * question, answered in the page, or the codebase step, done on the
 * candidate's computer, with its own start and its material: the repository
 * or the archive, the instructions and the tags.
 *
 * The laws. No solutions: for every attempt, at every moment, nothing the page
 * sends holds a question's right answer, sample answer or sample solution,
 * nor the explanation and the keywords of a browser question, which say what
 * a good answer holds. The codebase step's are its instructions and tags
 * ("Istruzioni dettagliate per il candidato" in the exercise editor), so they
 * are sent. Questions after the start: for every attempt, the page sends the
 * questions, in the exercise's order, only while the attempt is open and once
 * it has started; before, it sends the title, the time limits and how many
 * questions there are; a closed attempt gets nothing. An attempt completed
 * without ever starting is the edge: it is not pending, and still has no
 * right to the questions. The page shows the attempt as it is at each
 * request, never one rendered earlier. Material after its step's start: for
 * every attempt, the material is sent only once the codebase step has
 * started; until then the page says what the step asks, its time limit and
 * whether its code is a Git repository or a ZIP archive. In an exercise with
 * nothing else, starting the attempt starts the step.
 *
 * How the oracle knows. Every solution and every material in the database is
 * marked, so one sent under any name is found. The model replays the candidate's steps and
 * predicts every prop, so a field too many, or one the candidate needs and
 * does not get, shows. The steps run through the real services on the
 * in-memory database, beside another candidate's attempt; the page is called
 * as the server does, and its props are read as JSON.
 *
 * Limits: how the page draws what it receives is not judged.
 */
import { differs, oracleProperty, pass, type Observation, type Verdict } from "@tanstack/oracles";
import fc from "fast-check";
import type { ReactElement } from "react";
import { describe, vi } from "vitest";
import { memoryPrisma } from "../../mocks/memory-prisma";
import { checkProjectedReads, projectedReads } from "../../mocks/projected-reads";

vi.mock("@/lib/db", async () => ({ db: (await import("../../mocks/memory-prisma")).memoryPrisma.db }));
/** Whether the page waited for a request, as Next.js needs to not render it ahead of time */
const request = vi.hoisted(() => ({ waited: false }));
vi.mock("next/server", async (original) => ({
  ...(await original<object>()),
  connection: async () => {
    request.waited = true;
  },
}));

import ExerciseAttemptPage from "@/app/recruiting/[token]/page";
import { getExerciseAttemptByToken } from "@/lib/data/exercise-attempts";
import { completeExerciseAttempt, startCodebaseStep, startExerciseAttempt, submitExerciseAnswer } from "@/lib/services/exercise-attempts";
import { cancelSessionExercise } from "@/lib/services/session-exercises";
import { UserError } from "@/lib/services/user-error";

// ---------------------------------------------------------------- histories

const TYPES = ["multiple_choice", "open_question", "code_snippet", "behavioral_scenario"] as const;
const CODEBASES = ["none", "git", "zip"] as const;
/** What happens to the attempt; `finish` with no start before it is a request the page never makes */
const OPS = ["start", "answer", "codebase", "finish", "end", "cancel"] as const;
type Op = (typeof OPS)[number];

type History = {
  /** The browser questions' types, in the exercise's order */
  regular: (typeof TYPES)[number][];
  codebase: (typeof CODEBASES)[number];
  /** Only the required columns are filled */
  bare: boolean;
  timeLimit: boolean;
  steps: Op[];
};

const arbitrary = fc.record({
  regular: fc.array(fc.constantFrom(...TYPES), { maxLength: 4 }),
  codebase: fc.constantFrom(...CODEBASES),
  bare: fc.boolean(),
  timeLimit: fc.boolean(),
  steps: fc.array(fc.constantFrom(...OPS), { maxLength: 6 }),
});

const h = (steps: Op[], rest: Partial<History> = {}): History => ({ regular: ["multiple_choice", "open_question"], codebase: "none", bare: false, timeLimit: true, steps, ...rest });

const constructed = [
  {
    name: "every kind of question, from the link to the end",
    enters: ["start shown", "started", "answer saved", "completed", "codebase step waiting", "codebase step started", "closed after the start"],
    build: (): History => h(["start", "answer", "finish", "codebase", "end"], { regular: [...TYPES], codebase: "git" }),
  },
  {
    name: "a codebase step alone, with an archive",
    enters: ["start shown for a codebase step alone", "started", "codebase step started"],
    build: (): History => h(["start"], { regular: [], codebase: "zip" }),
  },
  {
    name: "an archive started beside the questions",
    enters: ["codebase step waiting", "codebase step started"],
    build: (): History => h(["start", "codebase"], { codebase: "zip" }),
  },
  {
    name: "questions with only what is required, no time limit",
    enters: ["start shown", "started", "nothing but the required columns"],
    build: (): History => h(["start"], { regular: [...TYPES], codebase: "git", bare: true, timeLimit: false }),
  },
  { name: "completed without starting", enters: ["start shown", "completed without starting"], build: (): History => h(["finish", "start"]) },
  { name: "the session ends before the start", enters: ["start shown", "closed before the start"], build: (): History => h(["end", "start"]) },
  { name: "cancelled before the start", enters: ["start shown", "closed before the start"], build: (): History => h(["cancel", "start"]) },
  { name: "cancelled after the start", enters: ["started", "closed after the start"], build: (): History => h(["start", "cancel"]) },
];

const histories = { arbitrary, states: [...new Set(constructed.flatMap((c) => c.enters))], runs: 40, fixedSeeds: [20261224], constructed };

type Plan = History;
/** The page offers no answer before the start: such a step is left out */
const resolve = (history: History): Plan => ({
  ...history,
  steps: history.steps.filter((op, i) => op !== "answer" || history.steps.slice(0, i).includes("start")),
});

// ---------------------------------------------------------------- rows

const TOKEN = "gettone";
const TITLE = "Esercizio tecnico";
/** A right answer no other number of the page is equal to */
const RIGHT_ANSWER = 7919;
const solution = (id: string, field: string) => `soluzione ${id} ${field}`;
/** The material of the codebase step: every text of it says so */
const material = (what: string) => `materiale ${what}`;
const ARCHIVE_SIZE = 204_811;
const CODEBASE_MINUTES = 45;
const EXERCISE_MINUTES = 30;

/** A stored question, every solution column filled */
function questionRow(id: string, type: string, { bare, codebase }: Pick<History, "bare" | "codebase">) {
  const step = type === "codebase";
  return {
    id,
    type,
    question: `domanda ${id}`,
    options: bare ? [] : [`prima di ${id}`, `seconda di ${id}`],
    codeSnippet: bare ? null : `codice ${id}`,
    language: bare ? null : `linguaggio ${id}`,
    repositoryUrl: step && codebase === "git" ? material("repository") : null,
    archiveUrl: step && codebase === "zip" ? material("archivio") : null,
    archiveName: step && codebase === "zip" ? material("nome") : null,
    archiveSize: step && codebase === "zip" ? ARCHIVE_SIZE : null,
    timeLimit: step && !bare ? CODEBASE_MINUTES : null,
    explanation: !step ? solution(id, "spiegazione") : bare ? null : material("istruzioni"),
    keywords: !step ? [solution(id, "parola chiave")] : bare ? [] : [material("react"), material("vitest")],
    correctAnswer: RIGHT_ANSWER,
    sampleAnswer: solution(id, "risposta"),
    sampleSolution: solution(id, "codice"),
    isFavorite: true,
    createdBy: "autore",
  };
}
const rowsOf = (plan: Plan) => [
  ...plan.regular.map((type, i) => questionRow(`q${i + 1}`, type, plan)),
  ...(plan.codebase === "none" ? [] : [questionRow("cb", "codebase", plan)]),
];

const timeOf = (step: number) => new Date(Date.UTC(2027, 0, 11, 9, step));

function load(plan: Plan) {
  const questions = rowsOf(plan);
  const link = (exerciseId: string, questionId: string, order: number) => ({ id: `${exerciseId}-${questionId}`, exerciseId, questionId, order });
  memoryPrisma.load({
    // The other candidate's rows come first, the questions out of order
    candidate: [{ id: "c2", firstName: "Bruno" }, { id: "c1", firstName: "Elena" }],
    phaseSession: [{ id: "s2", status: "in_progress" }, { id: "s1", status: "in_progress" }],
    exercise: [{ id: "e2", title: "Altro esercizio", timeLimit: 5 }, { id: "e1", title: TITLE, timeLimit: plan.timeLimit ? EXERCISE_MINUTES : null }],
    question: [questionRow("altra", "open_question", plan), ...questions],
    exerciseQuestion: [link("e2", "altra", 0), ...questions.map((q, i) => link("e1", q.id, i)).reverse()],
    exerciseAttempt: [
      { id: "a2", token: "altro", phaseSessionId: "s2", candidateId: "c2", exerciseId: "e2", status: "in_progress", startedAt: timeOf(0), codebaseStartedAt: null, answers: { altra: "sua" } },
      { id: "a1", token: TOKEN, phaseSessionId: "s1", candidateId: "c1", exerciseId: "e1", status: "pending", startedAt: null, codebaseStartedAt: null, answers: {} },
    ],
  });
}

// ---------------------------------------------------------------- model

type Expected = { pages: unknown[]; started: boolean[]; stepStarted: boolean[]; states: string[] };

/** What the candidate may read of a question; of the codebase step, its material only once it has started */
function shown(row: ReturnType<typeof questionRow>, stepStarted: boolean) {
  const { id, type, question, options, codeSnippet, language, timeLimit } = row;
  const { repositoryUrl, archiveUrl, archiveName, archiveSize, explanation: instructions, keywords: tags } = row;
  const step = type === "codebase";
  return {
    dbId: id,
    type,
    question,
    options,
    codeSnippet,
    language,
    timeLimit,
    source: !step ? null : archiveUrl ? "zip" : "git",
    material: step && stepStarted ? { repositoryUrl, archiveUrl, archiveName, archiveSize, instructions, tags } : null,
  };
}

function model(plan: Plan): Expected {
  const questions = rowsOf(plan);
  const step = questions.find((q) => q.type === "codebase");
  const timeLimit = plan.timeLimit ? EXERCISE_MINUTES : null;
  const states = new Set<string>();
  const attempt = { status: "pending", answers: {} as Record<string, string>, startedAt: null as string | null, codebaseStartedAt: null as string | null };
  let sessionOver = false;

  const page = () => {
    if (sessionOver || attempt.status === "cancelled") {
      states.add(attempt.startedAt ? "closed after the start" : "closed before the start");
      return {};
    }
    if (attempt.status === "pending") {
      states.add(plan.regular.length === 0 && step ? "start shown for a codebase step alone" : "start shown");
      return { token: TOKEN, exercise: { title: TITLE, timeLimit, questionCount: plan.regular.length, codebase: step ? { timeLimit: step.timeLimit } : null } };
    }
    states.add(attempt.startedAt === null ? "completed without starting" : attempt.status === "completed" ? "completed" : "started");
    if (attempt.startedAt && plan.bare) states.add("nothing but the required columns");
    if (Object.keys(attempt.answers).length > 0) states.add("answer saved");
    if (step && attempt.startedAt) states.add(attempt.codebaseStartedAt ? "codebase step started" : "codebase step waiting");
    return {
      exerciseAttempt: { token: TOKEN, ...attempt, answers: { ...attempt.answers } },
      exercise: { title: TITLE, timeLimit, questions: attempt.startedAt ? questions.map((q) => shown(q, attempt.codebaseStartedAt !== null)) : [] },
      candidateName: "Elena",
    };
  };

  const pages: unknown[] = [page()];
  const started = [false];
  const stepStarted = [false];
  plan.steps.forEach((op, i) => {
    const now = timeOf(i + 1).toISOString();
    const open = !sessionOver && ["pending", "in_progress"].includes(attempt.status);
    const begin = () => {
      attempt.status = "in_progress";
      attempt.startedAt = now;
    };
    if (op === "end") sessionOver = true;
    if (op === "cancel" && ["pending", "in_progress"].includes(attempt.status)) attempt.status = "cancelled";
    if (op === "finish" && open) attempt.status = "completed";
    if (op === "answer" && open && plan.regular.length > 0) attempt.answers.q1 = `risposta al passo ${i}`;
    if (op === "start" && open && attempt.status === "pending") {
      begin();
      if (plan.regular.length === 0 && step) attempt.codebaseStartedAt = now;
    }
    // The codebase step also starts after the questions are completed
    if (op === "codebase" && step && !sessionOver && attempt.status !== "cancelled" && !attempt.codebaseStartedAt) {
      if (attempt.status === "pending") begin();
      attempt.codebaseStartedAt = now;
    }
    pages.push(page());
    started.push(attempt.startedAt !== null);
    stepStarted.push(attempt.codebaseStartedAt !== null);
  });
  return { pages, started, stepStarted, states: [...states] };
}

// ---------------------------------------------------------------- driver

/** Calls the page as the server does and returns the props it sends to the browser */
async function open(token: string): Promise<unknown> {
  const params = Promise.resolve({ token });
  const suspense = (await ExerciseAttemptPage({ params })) as ReactElement<{ children: ReactElement }>;
  const content = suspense.props.children as ReactElement<object, (props: object) => Promise<ReactElement>>;
  request.waited = false;
  const sent = await content.type(content.props);
  if (!request.waited) return "rendered ahead of the request";
  return JSON.parse(JSON.stringify(sent.props));
}

const steps: Record<Op, (i: number) => Promise<unknown>> = {
  start: () => startExerciseAttempt(TOKEN),
  answer: (i) => submitExerciseAnswer(TOKEN, "q1", `risposta al passo ${i}`),
  codebase: () => startCodebaseStep(TOKEN),
  finish: () => completeExerciseAttempt(TOKEN),
  end: () => memoryPrisma.db.orm.public.PhaseSession.where({ id: "s1" }).updateFirst({ status: "completed" }),
  cancel: () => cancelSessionExercise(memoryPrisma.db as never, "s1"),
};

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    load(plan);
    observe("page 0", await open(TOKEN));
    for (const [i, op] of plan.steps.entries()) {
      vi.setSystemTime(timeOf(i + 1));
      await steps[op](i).catch((error: unknown) => {
        // A step the attempt refuses changes nothing
        if (!(error instanceof UserError)) throw error;
      });
      observe(`page ${i + 1}`, await open(TOKEN));
    }
    const unknown = await open("sconosciuto").catch((error: { digest?: string }) => error.digest ?? String(error));
    observe("unknown link", { read: (await getExerciseAttemptByToken("sconosciuto")) as null, page: unknown });
  } catch (error) {
    observe("crash", String(error));
  } finally {
    vi.useRealTimers();
  }
}

// ---------------------------------------------------------------- checks

/** Every text and number in what was sent, with the path that leads to it */
function leaves(value: unknown, path = ""): { path: string; leaf: unknown }[] {
  if (typeof value !== "object" || value === null) return [{ path, leaf: value }];
  return Object.entries(value).flatMap(([key, inner]) => leaves(inner, `${path}.${key}`));
}
const solutionsIn = (sent: unknown) =>
  leaves(sent)
    .filter(({ leaf }) => leaf === RIGHT_ANSWER || (typeof leaf === "string" && leaf.startsWith("soluzione")))
    .map(({ path }) => path);

const pagesOf = (trace: ReadonlyArray<Observation>) => trace.filter((o) => o.checkpoint.startsWith("page "));

const NO_SOLUTIONS = "no solutions";
function checkSolutions(_plan: Plan, trace: ReadonlyArray<Observation>): Verdict {
  for (const o of pagesOf(trace)) {
    const verdict = differs(`solutions sent, ${o.checkpoint}`, NO_SOLUTIONS, solutionsIn(o.value), []);
    if (verdict) return verdict;
  }
  return pass;
}

const AFTER_THE_START = "questions after the start";
function checkQuestions(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  const texts = (sent: unknown) => leaves(sent).map(({ leaf }) => leaf).filter((leaf) => typeof leaf === "string" && leaf.startsWith("domanda"));
  for (const [i, o] of pagesOf(trace).entries()) {
    const early = expected.started[i] ? null : differs(`questions sent before the start, ${o.checkpoint}`, AFTER_THE_START, texts(o.value), []);
    const verdict = early ?? differs(o.checkpoint, AFTER_THE_START, o.value, expected.pages[i]);
    if (verdict) return verdict;
  }
  const last = trace.at(-1);
  return differs("unknown link", AFTER_THE_START, last?.value, { read: null, page: "NEXT_HTTP_ERROR_FALLBACK;404" }) ?? pass;
}

const AFTER_THE_STEP = "material after its step's start";
function checkMaterial(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  // Under any name: where the page puts it is the other law's
  const materialIn = (sent: unknown) =>
    leaves(sent)
      .map(({ leaf }) => leaf)
      .filter((leaf) => leaf === ARCHIVE_SIZE || (typeof leaf === "string" && leaf.startsWith("materiale")))
      .sort();
  for (const [i, o] of pagesOf(trace).entries()) {
    const owed = expected.stepStarted[i] ? materialIn(expected.pages[i]) : [];
    const verdict = differs(`material sent, ${o.checkpoint}`, AFTER_THE_STEP, materialIn(o.value), owed);
    if (verdict) return verdict;
  }
  return pass;
}

const DECISION =
  "Decision by Paolo Bernardini (GitHub violabg), 2026-12-24: for every exercise, the candidate never receives the solutions, and receives the questions only after starting it.";

const base = {
  histories,
  resolve,
  model,
  reached: (_plan: Plan, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states,
  driver,
};

/** Changes the props of one page of the trace */
const editPage = (trace: ReadonlyArray<Observation>, checkpoint: string, edit: (sent: never) => unknown) =>
  trace.map((o) => (o.checkpoint === checkpoint ? { ...o, value: edit(structuredClone(o.value) as never) } : o));

describe("what the candidate's page receives", () => {
  oracleProperty({
    owns: ["app/recruiting/[token]/page.tsx", "lib/data/exercise-attempts.ts"],
    id: "candidate-page/no-solutions",
    ...base,
    law: {
      statement:
        "For every exercise attempt, at every moment, nothing the candidate's page sends to the browser holds a question's right answer, sample answer or sample solution, nor the explanation or the keywords of a question answered in the page.",
      authority: DECISION,
      limits: "The explanation and the keywords of the codebase step are its instructions and tags, written for the candidate: they are sent with its material.",
    },
    check: checkSolutions,
    calibrations: [
      {
        name: "the right answer beside the options",
        law: NO_SOLUTIONS,
        history: { constructed: "every kind of question, from the link to the end" },
        corrupt: (trace) =>
          editPage(trace, "page 1", (sent: { exercise: { questions: object[] } }) => {
            Object.assign(sent.exercise.questions[0]!, { correctAnswer: RIGHT_ANSWER });
            return sent;
          }),
      },
    ],
  });

  oracleProperty({
    owns: ["app/recruiting/[token]/page.tsx", "lib/data/exercise-attempts.ts"],
    id: "candidate-page/questions-after-the-start",
    ...base,
    law: {
      statement:
        "For every exercise attempt, the candidate's page receives the questions, in the exercise's order and each with all it takes to answer it, only once the attempt has started and while it is open; before the start it receives the title, the time limits and how many questions there are; once the session is over or the attempt is cancelled it receives nothing, and an unknown link is not found. Each request gets the attempt as it is at that moment.",
      authority: DECISION,
      limits: "How the page draws what it receives is not judged.",
    },
    check: checkQuestions,
    calibrations: [
      {
        name: "the questions sent with the start button",
        law: AFTER_THE_START,
        history: { constructed: "every kind of question, from the link to the end" },
        corrupt: (trace) => editPage(trace, "page 0", (sent: object) => ({ ...sent, questions: [{ question: "domanda q1" }] })),
      },
      {
        name: "a question without its options",
        law: AFTER_THE_START,
        history: { constructed: "every kind of question, from the link to the end" },
        corrupt: (trace) =>
          editPage(trace, "page 1", (sent: { exercise: { questions: { options?: string[] }[] } }) => {
            delete sent.exercise.questions[0]!.options;
            return sent;
          }),
      },
    ],
  });

  oracleProperty({
    owns: ["app/recruiting/[token]/page.tsx", "lib/data/exercise-attempts.ts"],
    id: "candidate-page/material-after-the-step",
    ...base,
    law: {
      statement:
        "For every exercise attempt, the candidate's page receives the material of the codebase step (its repository or archive, its instructions and its tags) only while the attempt is open and once that step has started; until then it receives what the step asks, its time limit and whether its code is a Git repository or a ZIP archive.",
      authority:
        "Decision by Paolo Bernardini (GitHub violabg), 2026-12-24: the link to the repository or to the archive of the practical step reaches the candidate only once they start that step.",
      limits: "A candidate may start the codebase step before completing the questions: its clock starts with it.",
    },
    check: checkMaterial,
    calibrations: [
      {
        name: "the repository sent with the questions",
        law: AFTER_THE_STEP,
        history: { constructed: "every kind of question, from the link to the end" },
        corrupt: (trace) => editPage(trace, "page 1", (sent: object) => ({ ...sent, repositoryUrl: material("repository") })),
      },
      {
        name: "a started step without its material",
        law: AFTER_THE_STEP,
        history: { constructed: "an archive started beside the questions" },
        corrupt: (trace) =>
          editPage(trace, "page 2", (sent: { exercise: { questions: { type: string; material: unknown }[] } }) => {
            sent.exercise.questions.find((q) => q.type === "codebase")!.material = null;
            return sent;
          }),
      },
    ],
  });

  oracleProperty({
    owns: ["lib/data/exercise-attempts.ts"],
    // The page's own read is the same at every step: the steps' services are left out
    ...projectedReads({ id: "candidate-page/projected-reads", histories, resolve: (history: History) => ({ ...history, steps: [] }), driver }),
    check: checkProjectedReads,
  });
});
