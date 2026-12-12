/**
 * This oracle owns what the candidate's exercise page saves: after every
 * click, the answers the server holds are the answers that were on screen at
 * each save point, and the attempt is completed once the candidate completes
 * it or the time runs out. Checked on the calls the page makes to the
 * exercise server actions, through the rendered `ExerciseAttemptClient`. It
 * owns `useExerciseAnswers` (hooks/use-exercise-answers.ts).
 *
 * ```tsx
 * // two questions, both saved ("uno", "due"); the page resumes on the last one
 * type("NUOVA"); click("Completa esercizio")          // → server holds { q1: "uno", q2: "NUOVA" }, completed
 * click("Precedente"); type("UNO BIS"); timeRunsOut() // → server holds { q1: "UNO BIS", q2: "due" }, completed
 * type("TRE"); click("Precedente")                    // → the answer on screen is saved before going back
 * ```
 *
 * Why would an edit be lost? The page keeps two answers for the question on
 * screen: the one saved, and the one in the editor. Saving "only when nothing
 * was saved yet" looks harmless on the way forward, but a candidate who goes
 * back to an answer and changes it, or who reloads with every answer saved,
 * finishes with the old answer on the server while the screen showed the new
 * one.
 *
 * The law. Save points: for every sequence of typing, Successiva,
 * Precedente, Completa esercizio and the timer running out, after each step
 * the server holds, for every question, the answer that was on screen at its
 * last save point (the saved answer if none), and the attempt is completed
 * after Completa esercizio or the time running out; meanwhile the page shows
 * the question the clicks led to and reports no error. Successiva, Precedente,
 * Completa esercizio and "Salva e completa" after the time runs out are the
 * save points. Decision by Paolo Bernardini (GitHub violabg), 2026-12-09: an
 * edit of an answer already saved is saved like a new one, and Precedente
 * saves the answer on screen.
 *
 * How the oracle knows. The model replays the clicks on the rules a
 * candidate sees: the page resumes on the first unanswered question (the
 * last one when every question has an answer); Successiva needs an answer on
 * screen; Precedente is there from the second question; Completa esercizio
 * is on the last question and needs every question answered. The driver
 * renders the real page with the server actions replaced by an in-memory
 * server, types into the answer field and clicks the real buttons; a click
 * on a button that is missing or disabled is no click. The answer field
 * (voice input) is a plain text area here, and the timer is a button that
 * fires its expiry: both stand in for inputs, not for the page's logic.
 *
 * Limits: open questions only (no multiple choice, code or codebase phase),
 * typed answers are never empty, and every server call succeeds; a refused
 * save and the "not active any more" screen are not exercised.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { oracleProperty, differs, pass, violation } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import fc from "fast-check";
import { describe, vi } from "vitest";

type Answer = string | { code: string } | null;

/** The in-memory server the page's actions talk to, and the errors the page shows */
const server = vi.hoisted(() => ({ answers: {} as Record<string, unknown>, completed: false, errors: [] as string[] }));

vi.mock("@/components/ui/toast", () => ({
  toast: Object.assign(() => undefined, {
    error: (title: string, options?: { description?: string }) => void server.errors.push(`${title}: ${options?.description ?? ""}`),
    success: () => undefined,
    info: () => undefined,
    warning: () => undefined,
  }),
  Toaster: () => null,
}));

vi.mock("@/lib/actions/exercise-attempts", () => ({
  submitAnswerAction: vi.fn(async (_token: string, questionId: string, answer: unknown) => {
    server.answers[questionId] = answer;
    return { success: true };
  }),
  completeExerciseAttemptAction: vi.fn(async () => {
    server.completed = true;
    return { success: true };
  }),
  startExerciseAttemptAction: vi.fn(async () => ({ success: true })),
}));
vi.mock("@/components/recruiting/voice-textarea", () => ({
  VoiceTextarea: ({ value, onChange }: { value: string | null; onChange: (value: string) => void }) => (
    <textarea aria-label="risposta" value={value ?? ""} onChange={(event) => onChange(event.target.value)} />
  ),
}));
vi.mock("@/components/recruiting/exercise-attempt-timer", () => ({
  ExerciseAttemptTimer: ({ onTimeExpired }: { onTimeExpired: () => void }) => (
    <button type="button" onClick={onTimeExpired}>
      Tempo finito
    </button>
  ),
}));

import { ExerciseAttemptClient } from "@/components/recruiting/exercise-attempt-client";

// ---------------------------------------------------------------- histories

const OPS = ["type", "next", "previous", "complete", "expire"] as const;
type Op = (typeof OPS)[number];

type History = { questions: number; saved: boolean[]; steps: number[] };

const historyArbitrary = fc.record({
  questions: fc.integer({ min: 1, max: 3 }),
  saved: fc.array(fc.boolean(), { minLength: 3, maxLength: 3 }),
  steps: fc.array(fc.integer({ min: 0, max: OPS.length - 1 }), { minLength: 1, maxLength: 14 }),
});

type Plan = { history: History; ids: string[]; initial: Record<string, string>; ops: { op: Op; text: string }[] };

function resolve(history: History): Plan {
  const ids = Array.from({ length: history.questions }, (_, i) => `q${i + 1}`);
  const initial = Object.fromEntries(ids.filter((_, i) => history.saved[i]).map((id) => [id, `salvata ${id}`]));
  return { history, ids, initial, ops: history.steps.map((op, i) => ({ op: OPS[op]!, text: `scritta al passo ${i}` })) };
}

const h = (questions: number, saved: boolean[], ops: Op[]): History => ({ questions, saved: [...saved, false, false, false].slice(0, 3), steps: ops.map((op) => OPS.indexOf(op)) });

const constructed = [
  {
    name: "edited saved answer, then Completa",
    enters: ["saved answer edited at a save point", "completed by the candidate"],
    build: (): History => h(2, [true, true], ["type", "complete"]),
  },
  {
    name: "back to a saved answer, edit, time runs out",
    enters: ["saved answer edited at a save point", "finished by the timer", "went back"],
    build: (): History => h(2, [true, true], ["previous", "type", "expire"]),
  },
  {
    name: "Precedente keeps the answer on screen",
    enters: ["new answer saved by Precedente", "went back", "completed by the candidate"],
    build: (): History => h(3, [false, false, false], ["type", "next", "type", "previous", "next", "next", "type", "complete"]),
  },
  {
    name: "back from a question left empty",
    enters: ["went back", "went back with nothing on screen"],
    build: (): History => h(2, [false, false], ["type", "next", "previous", "next", "type", "complete"]),
  },
  {
    name: "Completa before every question has an answer",
    enters: ["Completa unavailable", "Successiva unavailable"],
    build: (): History => h(2, [false, false], ["next", "type", "next", "complete", "type", "complete"]),
  },
];

const STATES = [
  "saved answer edited at a save point",
  "new answer saved by Precedente",
  "went back",
  "went back with nothing on screen",
  "completed by the candidate",
  "finished by the timer",
  "Completa unavailable",
  "Successiva unavailable",
];

const histories = { arbitrary: historyArbitrary, states: STATES, runs: 40, fixedSeeds: [20261209], constructed };

// ---------------------------------------------------------------- model

/** The server's answers and completion, the question the page shows (none once completed), and the errors it showed */
type Seen = { answers: Record<string, Answer>; completed: boolean; question: number | null; errors: string[] };
type Expected = { steps: Seen[]; states: string[] };

function model(plan: Plan): Expected {
  const { ids } = plan;
  const last = ids.length - 1;
  const saved: Record<string, Answer> = { ...plan.initial };
  const firstUnanswered = ids.findIndex((id) => saved[id] === undefined);
  let index = firstUnanswered === -1 ? last : firstUnanswered;
  let onScreen: Answer = saved[ids[index]!] ?? null;
  let completed = false;
  const states = new Set<string>();
  const steps: Seen[] = [];

  /** A save point stores the answer on screen */
  const savePoint = (via: string) => {
    if (onScreen === null) return;
    const id = ids[index]!;
    if (saved[id] !== undefined && saved[id] !== onScreen) states.add("saved answer edited at a save point");
    if (saved[id] === undefined && via === "previous") states.add("new answer saved by Precedente");
    saved[id] = onScreen;
  };
  const moveTo = (next: number) => {
    index = next;
    onScreen = saved[ids[index]!] ?? null;
  };

  for (const { op, text } of plan.ops) {
    if (!completed) {
      switch (op) {
        case "type":
          onScreen = text;
          break;
        case "next":
          if (index === last) break;
          if (onScreen === null) {
            states.add("Successiva unavailable");
            break;
          }
          savePoint(op);
          moveTo(index + 1);
          break;
        case "previous":
          if (index === 0) break;
          if (onScreen === null) states.add("went back with nothing on screen");
          savePoint(op);
          moveTo(index - 1);
          states.add("went back");
          break;
        case "complete":
          if (index !== last) break;
          if (!ids.every((id, i) => (i === index ? onScreen !== null : saved[id] !== undefined))) {
            states.add("Completa unavailable");
            break;
          }
          savePoint(op);
          completed = true;
          states.add("completed by the candidate");
          break;
        case "expire":
          savePoint(op);
          completed = true;
          states.add("finished by the timer");
          break;
      }
    }
    steps.push({ answers: { ...saved }, completed, question: completed ? null : index + 1, errors: [] });
  }
  return { steps, states: [...states] };
}

// ---------------------------------------------------------------- driver

const QUESTION = (id: string) => ({ dbId: id, id, type: "open_question", question: `Domanda ${id}`, keywords: [], sampleAnswer: "" });

const LABELS: Record<Exclude<Op, "type" | "expire">, RegExp> = {
  next: /^Successiva$/,
  previous: /^Precedente$/,
  complete: /^Completa esercizio$/,
};

/** Clicks the button when it is on the page and enabled */
async function click(name: RegExp) {
  const button = screen.queryAllByRole("button").find((b) => name.test(b.textContent?.trim() ?? ""));
  if (!button || (button as HTMLButtonElement).disabled) return;
  await act(async () => {
    fireEvent.click(button);
  });
}

const shownQuestion = () => {
  const match = /Domanda (\d+) di/.exec(document.body.textContent ?? "");
  return match ? Number(match[1]) : null;
};

async function perform(op: Op, text: string) {
  if (op === "type") {
    const field = screen.queryByLabelText("risposta");
    if (field) await act(async () => void fireEvent.change(field, { target: { value: text } }));
  } else if (op === "expire") {
    await click(/^Tempo finito$/);
    await click(/^Salva e completa$/);
  } else {
    await click(LABELS[op]);
  }
}

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  server.answers = { ...plan.initial };
  server.completed = false;
  server.errors = [];
  try {
    // An attempt with no answer yet comes from the server with `answers: null`
    const answers = Object.keys(plan.initial).length > 0 ? { ...plan.initial } : null;
    render(
      <ExerciseAttemptClient
        exerciseAttempt={{ token: "t", status: "in_progress", answers, startedAt: new Date().toISOString() }}
        exercise={{ title: "Esercizio", timeLimit: 30, questions: plan.ids.map(QUESTION) as never }}
        candidate={{ id: "c", name: "Carla", email: "carla@example.com" }}
      />,
    );
    for (const [i, { op, text }] of plan.ops.entries()) {
      await perform(op, text);
      observe(`step ${i}`, { answers: { ...server.answers }, completed: server.completed, question: shownQuestion(), errors: [...server.errors] });
    }
  } catch (error) {
    observe("crash", { error: String((error as Error).message ?? error) });
  } finally {
    cleanup();
  }
}

// ---------------------------------------------------------------- check

const LAW = "save points";
function check(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  for (const o of trace) {
    if (o.checkpoint === "crash") return violation(o.checkpoint, `the page threw: ${(o.value as { error: string }).error}`, LAW);
    if (!o.checkpoint.startsWith("step ")) continue;
    const want = expected.steps[Number(o.checkpoint.slice(5))]!;
    const seen = o.value as Seen;
    const verdict =
      differs(`${o.checkpoint} server answers`, LAW, seen.answers, want.answers) ??
      differs(`${o.checkpoint} completed`, LAW, seen.completed, want.completed) ??
      differs(`${o.checkpoint} question shown`, LAW, seen.question, want.question) ??
      differs(`${o.checkpoint} errors shown`, LAW, seen.errors, want.errors);
    if (verdict) return verdict;
  }
  return pass;
}

const editStep = (trace: ReadonlyArray<Observation>, checkpoint: string, edit: (seen: Seen) => Seen) =>
  trace.map((o) => (o.checkpoint === checkpoint ? { ...o, value: edit(o.value as Seen) } : o));

describe("exercise page save points", () => {
  oracleProperty({
    owns: ["hooks/use-exercise-answers.ts#useExerciseAnswers"],
    id: "exercise-answers/save-points",
    law: {
      statement:
        "For every sequence of typing, Successiva, Precedente, Completa esercizio and the time running out on the exercise page, after each step the server holds for every question the answer that was on screen at its last save point (Successiva, Precedente, Completa esercizio, Salva e completa after the time runs out), the saved answer if none, and the attempt is completed after Completa esercizio or the time running out; the page shows the question the clicks led to and reports no error.",
      authority:
        "Decision by Paolo Bernardini (GitHub violabg), 2026-12-09: an edit of an answer already saved is saved like a new one, and Precedente saves the answer on screen",
      limits: "Open questions only, non-empty typed answers, every server call succeeds; no codebase phase.",
    },
    histories,
    resolve,
    model: (plan: Plan) => model(plan),
    reached: (_plan: Plan, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states,
    driver,
    check,
    calibrations: [
      {
        name: "the old answer kept on Completa",
        law: LAW,
        history: { constructed: "edited saved answer, then Completa" },
        corrupt: (trace) => editStep(trace, "step 1", (seen) => ({ ...seen, answers: { ...seen.answers, q2: "salvata q2" } })),
      },
      {
        name: "Precedente goes forward",
        law: LAW,
        history: { constructed: "Precedente keeps the answer on screen" },
        corrupt: (trace) => editStep(trace, "step 3", (seen) => ({ ...seen, question: 3 })),
      },
      {
        name: "not completed when the time runs out",
        law: LAW,
        history: { constructed: "back to a saved answer, edit, time runs out" },
        corrupt: (trace) => editStep(trace, "step 2", (seen) => ({ ...seen, completed: false })),
      },
    ],
  });
});
