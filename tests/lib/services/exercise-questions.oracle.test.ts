/**
 * This oracle owns how saving an exercise writes its questions. It owns
 * lib/services/exercise-questions.ts.
 *
 * ```ts
 * // q1 is in ex1 and ex2
 * syncExerciseQuestions(tx, "ex1", [{ dbId: "q1", question: "Che cos'è una closure? (rivista)" }, …], "olga")
 * // → ex1 gets a new question with the edited text; q1 keeps its text, in ex2 too
 * syncExerciseQuestions(tx, "ex1", [{ dbId: "q2", question: "Spiega REST (rivista)" }], "olga")
 * // → q2, used only by ex1, is edited in place; q1, no longer in ex1, stays for ex2
 * ```
 *
 * The law, from decision 15 by Paolo Bernardini (GitHub violabg),
 * 2026-12-12 (next-steps/PERMISSIONS_DECISIONS.md): "Editing a question
 * shared by other exercises makes an independent copy." With the documented
 * rule of syncExerciseQuestions. For every save of an exercise's questions:
 * the exercise gets exactly the sent questions, in order; a sent question
 * that another exercise also uses keeps its text there, and the saved
 * exercise gets an independent copy when the text was changed (the same
 * question when it was not); a question no other exercise uses is edited in
 * place; a question without a known id is created; a copy is never a
 * favourite; a question the exercise no longer lists is deleted unless it is
 * a favourite or another exercise uses it; no other exercise changes; the
 * codebase question comes last; the save returns every archive of a
 * question the exercise no longer lists and every archive an edit in place
 * replaced (a copy keeps the original's archive, so it returns none).
 *
 * How the oracle knows. The model keeps the library as plain rows and each
 * exercise as a list of question ids; the driver runs the real sync on the
 * in-memory database (tests/mocks/memory-prisma.ts) and reads back every
 * exercise's questions and every original question after each step.
 *
 * Limits: one codebase question (q5) drives the archives; the returned
 * archives are compared as a set; a save never lists the same question
 * twice.
 */
import { oracleProperty, differs, pass, violation } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import fc from "fast-check";
import { describe } from "vitest";
import { memoryPrisma } from "../../mocks/memory-prisma";
import { checkProjectedReads, projectedReads } from "../../mocks/projected-reads";

import { syncExerciseQuestions } from "@/lib/services/exercise-questions";
import type { Prisma } from "@/lib/prisma/client";
import type { FlexibleQuestion } from "@/lib/schemas";

const AUTHORITY =
  'Decision 15 by Paolo Bernardini (GitHub violabg), 2026-12-12, next-steps/PERMISSIONS_DECISIONS.md: "Editing a question shared by other exercises makes an independent copy." With the rule documented on syncExerciseQuestions: questions no longer listed are deleted unless favourites or still used by another exercise.';

/** The library before the history: q1 shared by ex1 and ex2, q3 a favourite used by none */
const QUESTIONS = {
  q1: { text: "Che cos'è una closure?", favorite: false },
  q2: { text: "Spiega REST", favorite: false },
  q3: { text: "Domanda preferita", favorite: true },
  q4: { text: "Parla di SQL", favorite: false },
  q5: { text: "Sistema il bug nel repository", favorite: false },
} as const;
/** The codebase question and its archive before the history */
const CODEBASE = "q5";
const FIRST_ARCHIVE = "r2://q5/0";
type QuestionId = keyof typeof QUESTIONS;
const QUESTION_IDS = Object.keys(QUESTIONS) as QuestionId[];
const EXERCISES = { ex1: ["q1", "q2"], ex2: ["q4", "q1", "q5"], ex3: [] } as Record<string, QuestionId[]>;
const EXERCISE_IDS = Object.keys(EXERCISES);

/** One sent question: a known id (`ref` < 5, the question may be gone by then) or a new one (5 and 6), its text (and the codebase archive) kept or edited */
type Entry = { ref: number; edit: boolean };
type Step = { exercise: number; entries: Entry[] };
type History = { steps: Step[] };
type Plan = { history: History; commands: Step[] };

const resolve = (history: History): Plan => ({ history, commands: history.steps });

const e = (ref: QuestionId | "new" | "new2", edit = false): Entry => ({ ref: ref === "new" ? QUESTION_IDS.length : ref === "new2" ? QUESTION_IDS.length + 1 : QUESTION_IDS.indexOf(ref), edit });
const save = (exercise: string, ...entries: Entry[]): Step => ({ exercise: EXERCISE_IDS.indexOf(exercise), entries });

const constructed = [
  {
    name: "a shared question edited",
    enters: ["shared question copied", "shared question kept as it is", "own question edited in place", "dropped question kept: used elsewhere", "dropped question deleted"],
    build: (): History => ({
      steps: [save("ex2", e("q1"), e("q4", true)), save("ex2", e("q4")), save("ex2", e("q4"), e("q1", true)), save("ex1", e("q2", true))],
    }),
  },
  {
    name: "a shared codebase question",
    enters: ["codebase question placed last", "shared question kept as it is", "shared question copied", "replaced archive returned", "dropped archive returned"],
    build: (): History => ({
      steps: [save("ex1", e("q1"), e("q5"), e("q2")), save("ex1", e("q5", true), e("q1"), e("q2")), save("ex2", e("q4"), e("q1"), e("q5", true)), save("ex1", e("q1"))],
    }),
  },
  {
    name: "a shared favourite edited",
    enters: ["favourite copied as no favourite", "dropped question deleted"],
    build: (): History => ({
      steps: [save("ex1", e("q1"), e("q2"), e("q3")), save("ex3", e("q3", true)), save("ex3")],
    }),
  },
  {
    name: "favourites, new and gone questions",
    enters: ["new question created", "favourite added to an exercise", "dropped question kept: favourite", "gone question sent again"],
    build: (): History => ({
      steps: [save("ex3", e("q3"), e("new")), save("ex3", e("new", true), e("new2")), save("ex1"), save("ex1", e("q2"))],
    }),
  },
];

const histories = {
  arbitrary: fc.record({
    steps: fc.array(
      fc.record({
        exercise: fc.nat(EXERCISE_IDS.length - 1),
        entries: fc.uniqueArray(fc.record({ ref: fc.nat(QUESTION_IDS.length + 1), edit: fc.boolean() }), { maxLength: 4, selector: (entry) => entry.ref }),
      }),
      { minLength: 1, maxLength: 6 },
    ),
  }),
  states: [...new Set(constructed.flatMap((c) => c.enters))],
  runs: 80,
  fixedSeeds: [20261213],
  constructed,
};

// ---------------------------------------------------------------- model

/** An exercise's question as observed: the original id it still is, or "new", its text, whether a favourite, its archive and stored order */
type Listed = { id: QuestionId | "new"; text: string; favorite: boolean; archive: string | null; order: number };
type Tables = { exercises: Record<string, Listed[]>; originals: Record<QuestionId, string | null>; total: number; returned: string[] };
type Expected = { steps: Tables[]; states: string[] };

/** The text the driver sends for an entry, from the question's text when the step runs */
const sentText = (entry: Entry, current: string | null | undefined, step: number, index: number) => {
  const base = current ?? `Nuova domanda ${step}.${index}`;
  return entry.edit ? `${base} (rivista)` : base;
};

/** The archive the driver sends: only the codebase question has one, replaced when edited */
const sentArchive = (entry: Entry, current: string | null | undefined, step: number) =>
  QUESTION_IDS[entry.ref] === CODEBASE ? (entry.edit ? `r2://q5/${step + 1}` : (current ?? null)) : null;

function model(plan: Plan): Expected {
  type Row = { text: string; favorite: boolean; archive: string | null };
  const rows = new Map<string, Row>(
    QUESTION_IDS.map((id) => [id, { text: QUESTIONS[id].text, favorite: QUESTIONS[id].favorite, archive: id === CODEBASE ? FIRST_ARCHIVE : null }]),
  );
  const links: Record<string, string[]> = Object.fromEntries(EXERCISE_IDS.map((id) => [id, [...EXERCISES[id]!]]));
  const states = new Set<string>();
  const steps: Tables[] = [];
  let created = 0;
  plan.commands.forEach((c, step) => {
    const exercise = EXERCISE_IDS[c.exercise]!;
    const sentIds = c.entries.map((entry) => QUESTION_IDS[entry.ref]).filter((id): id is QuestionId => id !== undefined);
    const usedElsewhere = (id: string) => EXERCISE_IDS.some((other) => other !== exercise && links[other]!.includes(id));
    const returned: string[] = [];
    for (const id of links[exercise]!) {
      if (sentIds.includes(id as QuestionId)) continue;
      const archive = rows.get(id)!.archive;
      if (archive) {
        returned.push(archive);
        states.add("dropped archive returned");
      }
      if (rows.get(id)!.favorite) states.add("dropped question kept: favourite");
      else if (usedElsewhere(id)) states.add("dropped question kept: used elsewhere");
      else {
        rows.delete(id);
        states.add("dropped question deleted");
      }
    }
    const next: string[] = [];
    const isCodebase = (entry: Entry) => QUESTION_IDS[entry.ref] === CODEBASE;
    const indexed = c.entries.map((entry, index) => ({ entry, index }));
    const ordered = [...indexed.filter(({ entry }) => !isCodebase(entry)), ...indexed.filter(({ entry }) => isCodebase(entry))];
    if (indexed.some(({ entry }, i) => isCodebase(entry) && i < indexed.length - 1)) states.add("codebase question placed last");
    for (const { entry, index } of ordered) {
      const ref = QUESTION_IDS[entry.ref];
      const row = ref ? rows.get(ref) : undefined;
      const text = sentText(entry, row?.text, step, index);
      const archive = sentArchive(entry, row?.archive, step);
      if (ref && row) {
        const changed = text !== row.text || archive !== row.archive;
        if (usedElsewhere(ref) && changed) {
          const id = `copy-${created++}`;
          rows.set(id, { text, favorite: false, archive });
          next.push(id);
          states.add(row.favorite ? "favourite copied as no favourite" : "shared question copied");
        } else {
          if (usedElsewhere(ref)) states.add("shared question kept as it is");
          else if (changed) states.add("own question edited in place");
          if (row.favorite && !links[exercise]!.includes(ref)) states.add("favourite added to an exercise");
          if (row.archive && row.archive !== archive) {
            returned.push(row.archive);
            states.add("replaced archive returned");
          }
          row.text = text;
          row.archive = archive;
          next.push(ref);
        }
      } else {
        if (ref) states.add("gone question sent again");
        const id = `new-${created++}`;
        rows.set(id, { text, favorite: false, archive });
        next.push(id);
        states.add("new question created");
      }
    }
    links[exercise] = next;
    steps.push({
      exercises: Object.fromEntries(
        EXERCISE_IDS.map((id) => [
          id,
          links[id]!.map((q, order) => {
            const { text, favorite, archive } = rows.get(q)!;
            return { id: (QUESTION_IDS as string[]).includes(q) ? (q as QuestionId) : "new", text, favorite, archive, order };
          }),
        ]),
      ),
      originals: Object.fromEntries(QUESTION_IDS.map((id) => [id, rows.get(id)?.text ?? null])) as Record<QuestionId, string | null>,
      total: rows.size,
      returned: returned.sort(),
    });
  });
  return { steps, states: [...states] };
}

// ---------------------------------------------------------------- driver

const row = (id: string, text: string, favorite: boolean) => ({
  id, type: id === CODEBASE ? "codebase" : "open_question", question: text, keywords: [], explanation: null, options: [], correctAnswer: null, sampleAnswer: null, codeSnippet: null,
  sampleSolution: null, language: null, repositoryUrl: null, archiveUrl: id === CODEBASE ? FIRST_ARCHIVE : null, archiveName: null, archiveSize: null, timeLimit: null, isFavorite: favorite,
  createdBy: "olga", createdAt: new Date(0),
});

function seed() {
  memoryPrisma.load({
    user: [{ id: "olga", name: "Olga", actor: "owner", banned: false, emailVerified: true }],
    question: QUESTION_IDS.map((id) => row(id, QUESTIONS[id].text, QUESTIONS[id].favorite)),
    exercise: EXERCISE_IDS.map((id) => ({ id, title: id, positionId: null, positionPhaseId: null, createdBy: "olga", createdAt: new Date(0) })),
    exerciseQuestion: EXERCISE_IDS.flatMap((exerciseId) => EXERCISES[exerciseId]!.map((questionId, order) => ({ id: `${exerciseId}-${questionId}`, exerciseId, questionId, order }))),
  });
}

function readTables(returned: string[]): Tables {
  const db = memoryPrisma.snapshot();
  const question = (id: unknown) => (db.question ?? []).find((q) => q.id === id);
  const text = (id: unknown) => String(question(id)?.question);
  return {
    exercises: Object.fromEntries(
      EXERCISE_IDS.map((exerciseId) => [
        exerciseId,
        (db.exerciseQuestion ?? [])
          .filter((link) => link.exerciseId === exerciseId)
          .sort((a, b) => (a.order as number) - (b.order as number))
          .map((link) => ({
            id: (QUESTION_IDS as unknown[]).includes(link.questionId) ? (link.questionId as QuestionId) : "new",
            text: text(link.questionId),
            favorite: question(link.questionId)?.isFavorite === true,
            archive: (question(link.questionId)?.archiveUrl as string | null | undefined) ?? null,
            order: link.order as number,
          })),
      ]),
    ),
    originals: Object.fromEntries(QUESTION_IDS.map((id) => [id, (db.question ?? []).some((q) => q.id === id) ? text(id) : null])) as Record<QuestionId, string | null>,
    total: (db.question ?? []).length,
    returned: [...returned].sort(),
  };
}

type StepObserved = { tables: Tables; crash?: string };

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  seed();
  for (const [step, c] of plan.commands.entries()) {
    const exerciseId = EXERCISE_IDS[c.exercise]!;
    const db = memoryPrisma.snapshot();
    const questions = c.entries.map((entry, index) => {
      const ref = QUESTION_IDS[entry.ref];
      const current = ref ? (db.question ?? []).find((q) => q.id === ref) : undefined;
      const archive = sentArchive(entry, current?.archiveUrl as string | null | undefined, step);
      // As the exercise form sends a loaded question: its favourite flag included
      return {
        id: `form-${index}`,
        ...(ref ? { dbId: ref } : {}),
        type: ref === CODEBASE ? "codebase" : "open_question",
        question: sentText(entry, current?.question as string | undefined, step, index),
        keywords: [],
        ...(archive ? { archiveUrl: archive } : {}),
        ...(current ? { isFavorite: current.isFavorite === true } : {}),
      } as FlexibleQuestion;
    });
    let crash: string | undefined;
    let returned: string[] = [];
    try {
      const result = (await (memoryPrisma.client as { $transaction: (work: (tx: unknown) => Promise<unknown>) => Promise<unknown> }).$transaction((tx) =>
        syncExerciseQuestions((tx ?? memoryPrisma.client) as Prisma.TransactionClient, exerciseId, questions, "olga"),
      )) as { candidateArchiveUrls: string[] };
      returned = result.candidateArchiveUrls;
    } catch (error) {
      crash = String((error as Error).message ?? error);
    }
    observe(`step ${step}`, { tables: readTables(returned), ...(crash ? { crash } : {}) });
  }
}

const LAW = "shared questions";
function check(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  for (const o of trace) {
    const seen = o.value as StepObserved;
    const want = expected.steps[Number(o.checkpoint.slice(5))]!;
    if (seen.crash) return violation(o.checkpoint, `crashed: ${seen.crash}`, LAW);
    const verdict =
      differs(`${o.checkpoint} exercises`, LAW, seen.tables.exercises, want.exercises) ??
      differs(`${o.checkpoint} original questions`, LAW, seen.tables.originals, want.originals) ??
      differs(`${o.checkpoint} questions in the library`, LAW, seen.tables.total, want.total) ??
      differs(`${o.checkpoint} returned archives`, LAW, seen.tables.returned, want.returned);
    if (verdict) return verdict;
  }
  return pass;
}

const editStep = (trace: ReadonlyArray<Observation>, index: number, edit: (seen: StepObserved) => StepObserved) =>
  trace.map((o) => (o.checkpoint === `step ${index}` ? { ...o, value: edit(structuredClone(o.value) as StepObserved) } : o));

describe("questions shared by exercises", () => {
  oracleProperty({
    owns: ["lib/services/exercise-questions.ts"],
    id: "exercise-questions/shared",
    histories,
    resolve,
    model,
    reached: (_plan: Plan, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states,
    driver,
    law: {
      statement:
        "For every save of an exercise's questions: the exercise gets exactly the sent questions in order, the codebase question last; a sent question another exercise also uses keeps its content there, the saved exercise getting an independent copy, never a favourite, when the content changed and the same question when it did not; a question no other exercise uses is edited in place; one without a known id is created; one the exercise no longer lists is deleted unless a favourite or used by another exercise; no other exercise changes; the save returns the archives of the questions no longer listed and those an edit in place replaced.",
      authority: AUTHORITY,
      limits: "One codebase question drives the archives; returned archives are compared as a set; a save never lists the same question twice.",
    },
    check,
    calibrations: [
      {
        name: "the shared question edited in place",
        law: LAW,
        history: { constructed: "a shared question edited" },
        corrupt: (trace) =>
          // Step 2 edits q1 from ex2 while ex1 uses it: edited in place, ex1 would see the new text
          editStep(trace, 2, (seen) => {
            seen.tables.originals.q1 = "Che cos'è una closure? (rivista)";
            seen.tables.exercises.ex1![0]!.text = "Che cos'è una closure? (rivista)";
            seen.tables.exercises.ex2![1]!.id = "q1";
            seen.tables.total -= 1;
            return seen;
          }),
      },
      {
        name: "a favourite deleted when dropped",
        law: LAW,
        history: { constructed: "favourites, new and gone questions" },
        corrupt: (trace) =>
          editStep(trace, 1, (seen) => {
            seen.tables.originals.q3 = null;
            seen.tables.total -= 1;
            return seen;
          }),
      },
      {
        name: "a favourite copied as a favourite",
        law: LAW,
        history: { constructed: "a shared favourite edited" },
        corrupt: (trace) =>
          editStep(trace, 1, (seen) => {
            seen.tables.exercises.ex3![0]!.favorite = true;
            return seen;
          }),
      },
      {
        name: "a replaced archive not returned",
        law: LAW,
        history: { constructed: "a shared codebase question" },
        corrupt: (trace) =>
          editStep(trace, 2, (seen) => {
            seen.tables.returned = [];
            return seen;
          }),
      },
    ],
  });
});

describe("reads of exercise-questions", () => {
  oracleProperty({
    owns: [
      "lib/services/exercise-questions.ts",
    ],
    ...projectedReads({
      id: "exercise-questions/projected-reads",
      histories,
      resolve,
      driver,
      wholeRows: { "lib/services/exercise-questions.ts#syncExerciseQuestions: question.findUnique": "compares every content column of the stored question with the edit, to copy a shared question only when it changed" },
    }),
    check: checkProjectedReads,
  });
});
