/**
 * This oracle owns what managing an exercise stores and returns: creating
 * the exercise of a phase, editing one, detaching it from its phase
 * (`saveExercise`, `detachExerciseFromPhase`) and deleting it
 * (`deleteExercise`), checked on every exercise after each step, on what
 * each command returns, and on the archive cleanup an edit requests.
 *
 * ```ts
 * saveExercise(olga, { positionPhaseId: "ppB", title: "  Titolo con spazi  ", timeLimit: 45, questions }) // → { exerciseId, positionId: "posX", created: true }: "Titolo con spazi", by Olga, on ppB
 * saveExercise(olga, { positionPhaseId: "ppA", … }) // → refused: ppA already has exA
 * saveExercise(ada, { exerciseId: "exA", title, timeLimit: null, questions: [q2] }) // → exA keeps its phase, position and author; cleanup asked for q1's archive
 * detachExerciseFromPhase(olga, "exA") // → { positionId: "posX", positionPhaseId: "ppA" }: exA stays, with its attempt; ppA takes a new exercise
 * deleteExercise(ada, "exL") // → { exerciseId: "exL", positionId: "posX" }; every other exercise as it was
 * ```
 *
 * Why does an edit name the archive of a question it drops? The codebase
 * question's ZIP lives outside the database: once no question points at it
 * any more, nobody else will ever remove it. The edit asks for its cleanup
 * after the save, and the cleanup deletes only what nothing references.
 *
 * Three parts decide it. The link: an exercise belongs to one position and
 * at most one phase, and a phase has at most one exercise. The record:
 * title (trimmed), time limit, author, and the questions in their order,
 * the codebase question last. The request: an input the editor's schema
 * refuses changes nothing.
 *
 * The laws, decision by Paolo Bernardini (GitHub violabg), 2026-12-13.
 * Save: for every create or edit, the request is validated; a create needs
 * a phase without an exercise and stores the title, time limit, the phase,
 * its position and the actor as author; an edit stores the title and time
 * limit and keeps the phase, position and author; both store the questions
 * in order with the codebase question last, return the exercise, its
 * position and whether it was created, and an edit asks for the cleanup of
 * the archives of the questions it dropped. Detach: detaching keeps the
 * exercise and its attempts, frees the phase, and returns the position and
 * the phase it left; an exercise with no phase is refused. Delete: deleting
 * removes only that exercise, with its attempts, and returns it and its
 * position. Every refused command changes nothing.
 *
 * How the oracle knows. The model holds the exercises as plain records with
 * their question texts, replays the commands and predicts each outcome;
 * where two refusals apply, either message is allowed. The driver runs the
 * real services on the in-memory database (tests/mocks/memory-prisma.ts)
 * with the archive cleanup replaced by a recorder, and reads every
 * exercise back after each step. An exercise's questions are compared by
 * text: whether a shared question is reused or copied is the
 * exercise-questions oracle's law.
 *
 * Limits: the permission rules are the access oracle's; here Ada is an
 * admin, Olga the responsible of both positions, and Luca no one, so a
 * refusal for Luca stands for all of them. Deleting an exercise that does
 * not exist is refused like every other unknown exercise.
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

/** The archives each step asked to clean up, one list per request */
const cleanups: string[][] = [];
vi.mock("@/lib/services/codebase-archive", () => ({
  deleteUnreferencedCodebaseArchives: async (urls: readonly (string | null | undefined)[]) => void cleanups.push(urls.filter((u): u is string => Boolean(u))),
}));

import { deleteExercise, detachExerciseFromPhase, saveExercise } from "@/lib/services/exercises";
import type { FlexibleQuestion } from "@/lib/schemas";
import { UserError } from "@/lib/services/user-error";
import { ZodError } from "zod";

const AUTHORITY =
  "Decision by Paolo Bernardini (GitHub violabg), 2026-12-13: for every create or edit, validate the request, keep one exercise per phase, preserve the correct author, links, ordered questions, title and time limit, request cleanup of unused archives and return the correct IDs; detaching preserves the exercise and attempts; for every exercise deletion, affect only the requested record and return the promised IDs; invalid requests leave records unchanged";

const NOT_FOUND = "Esercizio non trovato o accesso negato.";
const PHASE_NOT_FOUND = "Fase non trovata";
const PHASE_TAKEN = "Questa fase ha già un esercizio";
const NOT_LINKED = "L'esercizio non è collegato a una fase.";
const PREPARER = "Solo il responsabile, gli intervistatori predefiniti della fase o un amministratore possono prepararla";
const ORGANIZER = "Solo il responsabile della posizione o un amministratore può farlo";
const ADMIN_ONLY = "Operazione riservata agli amministratori";
const NEEDS_PHASE = "La fase è obbligatoria per creare un esercizio";

// ---------------------------------------------------------------- the seed

const ACTORS = ["ada", "olga", "luca"] as const;
const ADMIN = "ada";
const OWNER = "olga";
/** Phases: ppA has exA, ppB and ppC have none; posX holds ppA and ppB, posY holds ppC */
const PHASES = { ppA: "posX", ppB: "posX", ppC: "posY" } as const;
const CODEBASE_TEXT = "Sistema il bug";
const ARCHIVE = "https://files.example.com/arch-1.zip";

type Exercise = { title: string; timeLimit: number | null; positionId: string; positionPhaseId: string | null; createdBy: string; questions: string[]; attempts: number };
const SEEDED: Record<string, Exercise> = {
  exA: { title: "Esercizio A", timeLimit: 30, positionId: "posX", positionPhaseId: "ppA", createdBy: OWNER, questions: ["Spiega REST", CODEBASE_TEXT], attempts: 1 },
  // A library exercise: no phase
  exL: { title: "Libreria", timeLimit: null, positionId: "posX", positionPhaseId: null, createdBy: OWNER, questions: ["Parla di SQL"], attempts: 0 },
};

// ---------------------------------------------------------------- histories

const OPS = ["create", "edit", "detach", "delete"] as const;
type Op = (typeof OPS)[number];
/** Where a create goes: a phase, a phase that does not exist, or no phase at all */
const TARGET_PHASES = ["ppA", "ppB", "ppC", "missing", "none"] as const;
/** What an edit, detach or delete names: the seeded exercises, the first one created, or none */
const TARGET_EXERCISES = ["exA", "exL", "created-1", "missing"] as const;
const TITLES = ["Esercizio nuovo", "  Titolo con spazi  ", "x"] as const;
const TIME_LIMITS = [null, 45, 200] as const;
/** The question sets sent: one plain question; the codebase question first and a new one; none; a multiple choice with too few options */
const QUESTION_SETS: FlexibleQuestion[][] = [
  [{ dbId: "q2", type: "open_question", question: "Spiega REST" }],
  [
    { dbId: "q1", type: "codebase", question: CODEBASE_TEXT, archiveUrl: ARCHIVE },
    { type: "open_question", question: "Nuova domanda" },
  ],
  [],
  [{ type: "multiple_choice", question: "Quale?", options: ["Uno", "Due"], correctAnswer: 0 }],
];
const MULTIPLE_CHOICE = "Le domande a scelta multipla richiedono almeno 4 opzioni (ognuna di almeno 3 caratteri) e una risposta corretta entro i limiti";

type Step = { op: number; phase: number; exercise: number; who: number; title: number; time: number; questions: number };
type History = { steps: Step[] };
type Command = {
  op: Op;
  phase: (typeof TARGET_PHASES)[number];
  exercise: (typeof TARGET_EXERCISES)[number];
  who: string;
  title: string;
  timeLimit: number | null;
  questions: number;
};
type Plan = { history: History; commands: Command[] };

const stepArbitrary = fc.record({
  op: fc.nat(OPS.length - 1),
  phase: fc.nat(TARGET_PHASES.length - 1),
  exercise: fc.nat(TARGET_EXERCISES.length - 1),
  who: fc.nat(ACTORS.length - 1),
  title: fc.nat(TITLES.length - 1),
  time: fc.nat(TIME_LIMITS.length - 1),
  questions: fc.nat(QUESTION_SETS.length - 1),
});

const resolve = (history: History): Plan => ({
  history,
  commands: history.steps.map((step) => ({
    op: OPS[step.op]!,
    phase: TARGET_PHASES[step.phase]!,
    exercise: TARGET_EXERCISES[step.exercise]!,
    who: ACTORS[step.who]!,
    title: TITLES[step.title]!,
    timeLimit: TIME_LIMITS[step.time]!,
    questions: step.questions,
  })),
});

/** A step by name, for the constructed histories */
const s = (op: Op, target: string, who: string, options: Partial<Pick<Step, "title" | "time" | "questions">> = {}): Step => ({
  op: OPS.indexOf(op),
  phase: Math.max(0, TARGET_PHASES.indexOf(target as (typeof TARGET_PHASES)[number])),
  exercise: Math.max(0, TARGET_EXERCISES.indexOf(target as (typeof TARGET_EXERCISES)[number])),
  who: ACTORS.indexOf(who as (typeof ACTORS)[number]),
  title: 0,
  time: 0,
  questions: 0,
  ...options,
});

const constructed = [
  {
    name: "a phase's exercise replaced",
    enters: ["phase already has an exercise", "edited", "archive dropped", "detached", "created", "codebase question moved last", "title trimmed"],
    build: (): History => ({
      steps: [
        s("create", "ppA", OWNER),
        s("edit", "exA", ADMIN, { time: 1, questions: 0 }),
        s("detach", "exA", OWNER),
        s("create", "ppA", OWNER, { title: 1, questions: 1 }),
        s("edit", "created-1", OWNER, { questions: 0 }),
        s("detach", "exA", OWNER),
        // The exercise created later: a detach that misses its own row leaves this one linked
        s("detach", "created-1", ADMIN),
      ],
    }),
  },
  {
    name: "invalid requests",
    enters: ["invalid title", "invalid time limit", "no questions", "malformed question", "create without a phase", "unknown phase", "unknown exercise", "not a preparer", "not an organizer"],
    build: (): History => ({
      steps: [
        s("create", "ppB", OWNER, { title: 2 }),
        s("edit", "exA", OWNER, { time: 2 }),
        s("create", "ppB", OWNER, { questions: 2 }),
        s("edit", "exL", OWNER, { questions: 3 }),
        s("create", "none", OWNER),
        s("create", "missing", OWNER),
        s("edit", "missing", OWNER),
        s("create", "ppC", "luca"),
        s("edit", "exL", "luca"),
        s("detach", "exL", OWNER),
        s("detach", "missing", OWNER),
      ],
    }),
  },
  {
    name: "deletions",
    enters: ["deleted", "delete refused to a non-admin", "delete of a missing exercise", "created"],
    build: (): History => ({
      steps: [s("delete", "exL", OWNER), s("delete", "exL", ADMIN), s("delete", "exL", ADMIN), s("create", "ppC", ADMIN, { questions: 1 }), s("delete", "exA", ADMIN), s("edit", "created-1", ADMIN, { title: 1, questions: 0 })],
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

type World = Record<string, Exercise>;
type Outcome = { accepted: boolean; errors: string[]; result?: Record<string, unknown>; cleanup: string[][] };
type Expected = { steps: Array<{ outcome: Outcome; world: World }>; states: string[] };

/** The questions as stored: the plain ones in the order sent, the codebase one last */
const storedTexts = (set: readonly FlexibleQuestion[]) => [...set.filter((q) => q.type !== "codebase"), ...set.filter((q) => q.type === "codebase")].map((q) => q.question);

/** The schema's messages that apply to a request, in no particular order */
function invalid(c: Command, creating: boolean, states: Set<string>): string[] {
  const errors: string[] = [];
  if (c.title.trim().length < 2) errors.push("Il titolo deve contenere almeno 2 caratteri") && states.add("invalid title");
  if (c.timeLimit !== null && c.timeLimit > 120) errors.push("Il tempo limite massimo è 120 minuti") && states.add("invalid time limit");
  if (QUESTION_SETS[c.questions]!.length === 0) errors.push("Almeno una domanda è obbligatoria") && states.add("no questions");
  // The editor's own reason for a malformed question, as the form shows it
  if (QUESTION_SETS[c.questions]!.some((q) => q.type === "multiple_choice" && (q.options?.length ?? 0) < 4)) errors.push(MULTIPLE_CHOICE) && states.add("malformed question");
  if (creating && c.phase === "none") errors.push(NEEDS_PHASE) && states.add("create without a phase");
  return errors;
}

function model(plan: Plan): Expected {
  const world: World = structuredClone(SEEDED);
  const states = new Set<string>();
  const steps: Expected["steps"] = [];
  let created = 0;

  for (const c of plan.commands) {
    const errors: string[] = [];
    let result: Record<string, unknown> | undefined;
    const cleanup: string[][] = [];
    const id = c.exercise;
    const exercise = world[id];
    const set = QUESTION_SETS[c.questions]!;
    switch (c.op) {
      case "create": {
        errors.push(...invalid(c, true, states));
        if (errors.length > 0) break;
        const position = PHASES[c.phase as keyof typeof PHASES];
        if (!position) {
          errors.push(PHASE_NOT_FOUND);
          states.add("unknown phase");
          break;
        }
        // Who prepares a phase: the responsible or an admin (the access oracle's law)
        if (c.who !== ADMIN && c.who !== OWNER) {
          errors.push(PREPARER);
          states.add("not a preparer");
          break;
        }
        if (Object.values(world).some((x) => x.positionPhaseId === c.phase)) {
          errors.push(PHASE_TAKEN);
          states.add("phase already has an exercise");
          break;
        }
        created += 1;
        const label = `created-${created}`;
        world[label] = { title: c.title.trim(), timeLimit: c.timeLimit, positionId: position, positionPhaseId: c.phase, createdBy: c.who, questions: storedTexts(set), attempts: 0 };
        states.add("created");
        if (c.title !== c.title.trim()) states.add("title trimmed");
        if (set[0]?.type === "codebase") states.add("codebase question moved last");
        result = { exerciseId: label, positionId: position, created: true };
        break;
      }
      case "edit": {
        errors.push(...invalid(c, false, states));
        if (errors.length > 0) break;
        if (!exercise) {
          errors.push(NOT_FOUND);
          states.add("unknown exercise");
          break;
        }
        // An exercise on a phase is edited by who prepares it, a library one by the position's organizers
        if (c.who !== ADMIN && c.who !== OWNER) {
          errors.push(exercise.positionPhaseId ? PREPARER : ORGANIZER);
          states.add(exercise.positionPhaseId ? "not a preparer" : "not an organizer");
          break;
        }
        const dropped = exercise.questions.includes(CODEBASE_TEXT) && !storedTexts(set).includes(CODEBASE_TEXT);
        if (dropped) states.add("archive dropped");
        cleanup.push(dropped ? [ARCHIVE] : []);
        Object.assign(exercise, { title: c.title.trim(), timeLimit: c.timeLimit, questions: storedTexts(set) });
        states.add("edited");
        result = { exerciseId: id, positionId: exercise.positionId, created: false };
        break;
      }
      case "detach": {
        if (!exercise) errors.push(NOT_FOUND) && states.add("unknown exercise");
        else if (!exercise.positionPhaseId) errors.push(NOT_LINKED);
        else if (c.who !== ADMIN && c.who !== OWNER) errors.push(PREPARER) && states.add("not a preparer");
        if (errors.length > 0) break;
        result = { positionId: exercise!.positionId, positionPhaseId: exercise!.positionPhaseId };
        exercise!.positionPhaseId = null;
        states.add("detached");
        break;
      }
      case "delete": {
        if (c.who !== ADMIN) errors.push(ADMIN_ONLY) && states.add("delete refused to a non-admin");
        else if (!exercise) errors.push(NOT_FOUND) && states.add("delete of a missing exercise");
        if (errors.length > 0) break;
        result = { exerciseId: id, positionId: exercise!.positionId };
        delete world[id];
        states.add("deleted");
        break;
      }
    }
    steps.push({ outcome: { accepted: errors.length === 0, errors, cleanup, ...(result ? { result } : {}) }, world: structuredClone(world) });
  }
  return { steps, states: [...states] };
}

// ---------------------------------------------------------------- driver

const BASE = Date.UTC(2027, 0, 1);

function seed() {
  memoryPrisma.load({
    user: ACTORS.map((id) => ({ id, name: id, actor: id === ADMIN ? "admin" : "user", banned: false, emailVerified: true })),
    position: ["posX", "posY"].map((id) => ({ id, title: "Dev", ownerId: OWNER, engagementType: "internal", status: "open" })),
    positionPhase: Object.entries(PHASES).map(([id, positionId], order) => ({ id, positionId, name: id, type: "technical", order })),
    exercise: Object.entries(SEEDED).map(([id, x]) => ({ id, title: x.title, timeLimit: x.timeLimit, positionId: x.positionId, positionPhaseId: x.positionPhaseId, createdBy: x.createdBy, createdAt: new Date(BASE) })),
    question: [
      { id: "q1", type: "codebase", question: CODEBASE_TEXT, archiveUrl: ARCHIVE, keywords: [], options: [], isFavorite: false, createdBy: OWNER },
      { id: "q2", type: "open_question", question: "Spiega REST", keywords: [], options: [], isFavorite: false, createdBy: OWNER },
      { id: "q4", type: "open_question", question: "Parla di SQL", keywords: [], options: [], isFavorite: false, createdBy: OWNER },
    ],
    exerciseQuestion: [
      { id: "eq1", exerciseId: "exA", questionId: "q2", order: 0 },
      { id: "eq2", exerciseId: "exA", questionId: "q1", order: 1 },
      { id: "eq3", exerciseId: "exL", questionId: "q4", order: 0 },
    ],
    exerciseAttempt: [{ id: "atA", phaseSessionId: "sx", candidateId: "c1", exerciseId: "exA", status: "completed", token: "tok-A", answers: {} }],
  });
}

type StepObserved = { accepted: boolean; error?: string; crash?: boolean; result?: unknown; cleanup: string[][]; world: World };

/** Every exercise read back; a created one keeps the name of its order of creation, even once deleted */
function read(labels: Map<string, string>): World {
  const db = memoryPrisma.snapshot();
  const world: World = {};
  for (const row of db.exercise ?? []) {
    const id = row.id as string;
    if (!labels.has(id)) labels.set(id, id in SEEDED ? id : `created-${[...labels.values()].filter((l) => l.startsWith("created-")).length + 1}`);
    const label = labels.get(id)!;
    const links = (db.exerciseQuestion ?? []).filter((x) => x.exerciseId === id).sort((a, b) => (a.order as number) - (b.order as number));
    world[label] = {
      title: row.title as string,
      timeLimit: (row.timeLimit as number | null | undefined) ?? null,
      positionId: row.positionId as string,
      positionPhaseId: (row.positionPhaseId as string | null | undefined) ?? null,
      createdBy: row.createdBy as string,
      questions: links.map((x) => (db.question ?? []).find((q) => q.id === x.questionId)?.question as string),
      attempts: (db.exerciseAttempt ?? []).filter((x) => x.exerciseId === id).length,
    };
  }
  return world;
}

async function run(c: Command, labels: Map<string, string>): Promise<unknown> {
  const actor = { userId: c.who, role: c.who === ADMIN ? ("admin" as const) : ("user" as const) };
  const exerciseId = [...labels].find(([, label]) => label === c.exercise)?.[0] ?? "missing-exercise";
  const fields = { title: c.title, timeLimit: c.timeLimit, questions: QUESTION_SETS[c.questions]! };
  switch (c.op) {
    case "create":
      return saveExercise(actor, { ...fields, ...(c.phase === "none" ? {} : { positionPhaseId: c.phase === "missing" ? "missing-phase" : c.phase }) });
    case "edit":
      return saveExercise(actor, { ...fields, exerciseId });
    case "detach":
      return detachExerciseFromPhase(actor, exerciseId);
    case "delete":
      return deleteExercise(actor, exerciseId);
  }
}

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(BASE);
  try {
    seed();
    const labels = new Map<string, string>();
    read(labels);
    for (const [i, c] of plan.commands.entries()) {
      cleanups.length = 0;
      let outcome: Omit<StepObserved, "world" | "cleanup"> = { accepted: true };
      try {
        outcome = { accepted: true, result: await run(c, labels) };
      } catch (error) {
        // A refused request reaches the user as the action layer shows it: a validation error by its first message
        const message = error instanceof ZodError ? error.issues[0]!.message : String((error as Error).message ?? error);
        outcome = { accepted: false, error: message, crash: !(error instanceof UserError) && !(error instanceof ZodError) };
      }
      const world = read(labels);
      const result =
        outcome.result === undefined
          ? undefined
          : Object.fromEntries(Object.entries(outcome.result as Record<string, unknown>).map(([key, value]) => [key, typeof value === "string" ? (labels.get(value) ?? value) : value]));
      observe(`step ${i}`, { ...outcome, result, cleanup: structuredClone(cleanups), world });
    }
  } finally {
    vi.useRealTimers();
  }
}

// ---------------------------------------------------------------- checks

const LAWS = { save: "save", detach: "detach", delete: "delete" } as const;
type LawKey = keyof typeof LAWS;
const OPS_OF: Record<LawKey, readonly Op[]> = { save: ["create", "edit"], detach: ["detach"], delete: ["delete"] };

/** The law's commands: acceptance, reason, result and cleanup; every exercise after every step */
function checkOf(key: LawKey) {
  const law = LAWS[key];
  return (plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict => {
    for (const o of trace) {
      if (!o.checkpoint.startsWith("step ")) continue;
      const i = Number(o.checkpoint.slice(5));
      const seen = o.value as StepObserved;
      const want = expected.steps[i]!;
      if (seen.crash) return violation(o.checkpoint, `crashed: ${seen.error}`, law);
      if (OPS_OF[key].includes(plan.commands[i]!.op)) {
        const verdict =
          differs(`${o.checkpoint} accepted`, law, seen.accepted, want.outcome.accepted) ??
          (!seen.accepted && !want.outcome.errors.includes(seen.error!)
            ? violation(o.checkpoint, `refused with "${seen.error}", expected one of ${JSON.stringify(want.outcome.errors)}`, law)
            : undefined) ??
          (want.outcome.result ? differs(`${o.checkpoint} result`, law, seen.result, want.outcome.result) : undefined) ??
          differs(`${o.checkpoint} archive cleanup`, law, seen.cleanup, want.outcome.cleanup);
        if (verdict) return verdict;
      }
      const world = differs(`${o.checkpoint} exercises`, law, seen.world, want.world);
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

describe("managing an exercise", () => {
  oracleProperty({
    owns: ["lib/services/exercises.ts#saveExercise"],
    id: "exercise-management/save",
    ...common,
    law: {
      statement:
        "For every create or edit of an exercise: a request the editor's schema refuses changes nothing; a create needs an existing phase without an exercise and stores the trimmed title, time limit, the phase, its position and the actor as author; an edit keeps the phase, position and author and stores the trimmed title and time limit; both store the questions in order with the codebase question last and return the exercise, its position and whether it was created; an edit asks for the cleanup of the archives of the questions it dropped.",
      authority: AUTHORITY,
      limits: "Questions are compared by text; one codebase question carries an archive.",
    },
    check: checkOf("save"),
    calibrations: [
      {
        name: "a second exercise on one phase",
        law: LAWS.save,
        history: { constructed: "a phase's exercise replaced" },
        corrupt: (trace) => editStep(trace, 0, (seen) => void Object.assign(seen, { accepted: true, error: undefined })),
      },
      {
        name: "an edit taking the editor as author",
        law: LAWS.save,
        history: { constructed: "a phase's exercise replaced" },
        corrupt: (trace) => editStep(trace, 1, (seen) => void (seen.world.exA!.createdBy = ADMIN)),
      },
      {
        name: "a dropped archive left behind",
        law: LAWS.save,
        history: { constructed: "a phase's exercise replaced" },
        corrupt: (trace) => editStep(trace, 1, (seen) => void (seen.cleanup = [[]])),
      },
    ],
  });

  oracleProperty({
    owns: ["lib/services/exercises.ts#detachExerciseFromPhase"],
    id: "exercise-management/detach",
    ...common,
    law: {
      statement:
        "For every detach: the exercise stays, with its attempts, without a phase, and the phase can take a new exercise; it returns the position and the phase it left; an unknown exercise or one with no phase is refused.",
      authority: AUTHORITY,
      limits: "One exercise carries an attempt.",
    },
    check: checkOf("detach"),
    calibrations: [
      {
        name: "the attempts lost on detach",
        law: LAWS.detach,
        history: { constructed: "a phase's exercise replaced" },
        corrupt: (trace) => editStep(trace, 2, (seen) => void (seen.world.exA!.attempts = 0)),
      },
      {
        name: "no phase returned",
        law: LAWS.detach,
        history: { constructed: "a phase's exercise replaced" },
        corrupt: (trace) => editStep(trace, 2, (seen) => void ((seen.result as Record<string, unknown>).positionPhaseId = null)),
      },
    ],
  });

  oracleProperty({
    owns: ["lib/services/exercises.ts#deleteExercise"],
    id: "exercise-management/delete",
    ...common,
    law: {
      statement: "For every delete by an admin: only that exercise goes, with its attempts, and it returns the exercise and its position; anyone else is refused, and so is an exercise that does not exist.",
      authority: AUTHORITY,
      limits: "Validation errors are compared by the first message, as the action layer shows them.",
    },
    check: checkOf("delete"),
    calibrations: [
      {
        name: "another exercise deleted too",
        law: LAWS.delete,
        history: { constructed: "deletions" },
        corrupt: (trace) => editStep(trace, 1, (seen) => void delete seen.world.exA),
      },
    ],
  });
});

describe("reads of exercise management", () => {
  oracleProperty({
    owns: ["lib/services/exercises.ts#saveExercise", "lib/services/exercises.ts#detachExerciseFromPhase", "lib/services/exercises.ts#deleteExercise"],
    ...projectedReads({
      id: "exercise-management/projected-reads",
      histories,
      resolve,
      driver,
      wholeRows: { "lib/services/exercise-questions.ts#syncExerciseQuestions: question.findUnique": "compares every content column of the stored question with the edit, to copy a shared question only when it changed" },
    }),
    check: checkProjectedReads,
  });
});
