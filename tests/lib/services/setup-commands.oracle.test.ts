/**
 * This oracle owns what the setup commands store and return: saving a
 * phase's preparation (`savePhasePreparation`), editing, deleting, opening
 * and closing a position (`updatePosition`, `deletePosition`,
 * `updatePositionStatus`), creating, editing and deleting a preset
 * (`createPreset`, `updatePreset`, `deletePreset`) and removing a question
 * from an exercise (`removeQuestionFromExercise`), checked on the positions,
 * preparations, exercises, questions and presets after each step.
 *
 * ```ts
 * savePhasePreparation(ivo, { positionPhaseId: "ppA1", version: 2, items, interviewerIds: ["ivo"] }) // → { version: 3, positionId: "posA" }: the items in the order sent
 * savePhasePreparation(ivo, { …, interviewerIds: ["ivo", "piero"] }) // → refused: changing the panel is the responsible's
 * updatePosition(olga, "posA", { …, engagementType: "external" }) // → refused: posA has an application
 * updatePositionStatus(olga, "posB", "open") // → refused: posB has no phase
 * removeQuestionFromExercise(olga, "exA", "q2") // → { wasDeleted: false, wasFavorite: false, wasLinkedElsewhere: true }: exL keeps q2
 * removeQuestionFromExercise(olga, "exA", "q1") // → { wasDeleted: true, … }; cleanup asked for q1's archive
 * removeQuestionFromExercise(olga, "exA", "q4") // → refused: exA does not hold q4
 * createPreset(olga, { name: "preset-p1", … }) // → refused: the name is taken
 * ```
 *
 * Why is Ivo refused when he adds Piero, but not when he rewrites the
 * checklist? A default interviewer prepares the phase, but who prepares it
 * is the responsible's choice: a save that keeps the panel is preparing, a
 * save that changes it is organizing. The same form makes both.
 *
 * Three parts decide every command. The owner: the position's responsible,
 * who organizes it, and changes with a transfer. The version: a preparation
 * saved on an older version is someone else's lost edit. The link: a
 * question stays while a favourite or another exercise holds it.
 *
 * The laws, decision by Paolo Bernardini (GitHub violabg), 2026-12-13.
 * Preparation: for every save, the version sent must be the stored one and
 * every interviewer an enabled user; it replaces that phase's items, in the
 * order sent, and its default interviewers, and returns the next version
 * and the position. Position: an edit needs an eligible responsible (an
 * enabled Responsabile or Amministratore), stores the title, trimmed
 * description, responsible, and the optional fields sent, and keeps the
 * engagement type once the position has an application; opening and
 * reopening need a phase; a draft only opens, an open position only
 * closes, a closed one only reopens; a position with applications is never
 * deleted, and deleting one takes its phases, preparations and exercises.
 * Preset: deleting removes only that preset. Question: removing a question
 * from an exercise deletes it only when it is no favourite and no other
 * exercise holds it, asking for its archive's cleanup, otherwise unlinks it
 * from that exercise alone, and says which of the three it was. A refused
 * command changes nothing.
 *
 * Decisions of 2026-12-24. An interviewer named twice in a preparation is
 * one interviewer. A question is removed only from an exercise that holds
 * it. A preset created or edited stores exactly the fields sent and returns
 * its id; a name another preset has is refused, in a creation and in an
 * edit; an edit of a missing preset is refused.
 *
 * How the oracle knows. The model holds the world as plain records and
 * replays the commands; where two refusals apply, either message is
 * allowed. The driver runs the real services on the in-memory database
 * (tests/mocks/memory-prisma.ts), with the archive cleanup replaced by a
 * recorder, and reads the world back after each step.
 *
 * Limits: the permission rules are the access oracle's, and the transfer
 * record the history oracle's. Two creations of the same name at the same
 * instant are not generated.
 */
import { oracleProperty, differs, pass, violation } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import fc from "fast-check";
import { describe, vi } from "vitest";
import { ZodError } from "zod";
import { memoryPrisma } from "../../mocks/memory-prisma";
import { checkProjectedReads, projectedReads } from "../../mocks/projected-reads";

vi.mock("@/lib/db", async () => ({
  db: (await import("../../mocks/memory-prisma")).memoryPrisma.db,
}));

/** The archives each step asked to clean up, one list per request */
const cleanups: string[][] = [];
vi.mock("@/lib/services/codebase-archive", () => ({
  deleteUnreferencedCodebaseArchives: async (urls: readonly (string | null | undefined)[]) => void cleanups.push(urls.filter((u): u is string => Boolean(u))),
}));

import { savePhasePreparation } from "@/lib/services/phase-preparations";
import { deletePosition, updatePosition, updatePositionStatus } from "@/lib/services/positions";
import { createPreset, deletePreset, updatePreset } from "@/lib/services/presets";
import { removeQuestionFromExercise } from "@/lib/services/questions";
import { UserError } from "@/lib/services/user-error";
import { createPresetSchema, updatePresetSchema } from "@/lib/schemas";

const AUTHORITY =
  "Decision by Paolo Bernardini (GitHub violabg), 2026-12-13: for every phase preparation, require the current version and valid interviewers, replace only that phase's ordered content and defaults, and return the new version and position; for every position, validate the owner, preserve edits and transfers, lock engagement after the first application, require phases to open or reopen, and block deletion with applications; for every preset deletion, affect only the requested record; for every question removal, keep favorites and shared questions, clean up unused archives and return accurate flags. Decisions by Paolo Bernardini (GitHub violabg), 2026-12-24, closing the open decisions on these commands: a preset create or edit stores exactly the fields sent and returns the preset's id, a missing preset is refused, and a name already taken is refused with a clear message; an interviewer sent twice counts once; a question is removed only from an exercise that holds it";

const ORGANIZER = "Solo il responsabile della posizione o un amministratore può farlo";
const PREPARER = "Solo il responsabile, gli intervistatori predefiniti della fase o un amministratore possono prepararla";
const ADMIN_ONLY = "Operazione riservata agli amministratori";
const CONFLICT = "La preparazione è stata modificata da un altro utente. Ricarica la pagina.";
const BAD_INTERVIEWER = "Intervistatore non valido";
const SHORT_ITEM = "Ogni voce deve avere almeno 3 caratteri";
const PHASE_NOT_FOUND = "Fase non trovata";
const POSITION_NOT_FOUND = "Posizione non trovata";
const BAD_OWNER = "Il responsabile della posizione deve essere un Responsabile o un Amministratore";
const ENGAGEMENT_LOCKED = "Il tipo di ingaggio non si cambia dopo la prima candidatura";
const SHORT_TITLE = "Il titolo deve avere almeno 2 caratteri";
const HAS_APPLICATIONS = "La posizione ha candidature: chiudila invece di eliminarla";
const NO_PHASES = "Aggiungi almeno una fase al percorso per aprire la posizione";
const PRESET_NOT_FOUND = "Preset non trovato";
const PRESET_NAME_TAKEN = "Esiste già un preset con questo nome";
const EXERCISE_NOT_FOUND = "Esercizio non trovato";
const QUESTION_NOT_FOUND = "Domanda non trovata";
const NOT_IN_EXERCISE = "La domanda non fa parte di questo esercizio";
const STATUS_IN_SENTENCE = { draft: "in bozza", open: "aperta", closed: "chiusa" } as const;
const STATUS_LABEL = { draft: "Bozza", open: "Aperta", closed: "Chiusa" } as const;
type Status = keyof typeof STATUS_LABEL;

// ---------------------------------------------------------------- the seed

/** Ada is an admin, Olga and Piero responsibles, Ivo an interviewer, Bina a disabled responsible */
const USERS = { ada: "admin", olga: "owner", piero: "owner", ivo: "interviewer", bina: "owner" } as const;
const ACTORS = ["ada", "olga", "piero", "ivo"] as const;
const BANNED = new Set(["bina"]);

type Item = { kind: "checklist" | "question"; text: string; origin: "manual" | "position" };
type Prep = { version: number; items: Item[]; interviewers: string[] };
type Position = {
  status: Status;
  ownerId: string;
  engagementType: string;
  title: string;
  description: string | null;
  experienceLevel: string;
  skills: string[];
  softSkills: string[];
  contractType: string | null;
  applications: number;
};
/** A preset's columns; an empty one is null, or an empty list */
type PresetFields = Record<string, unknown>;
type World = {
  positions: Record<string, Position>;
  phases: Record<string, { positionId: string; prep: Prep | null }>;
  exercises: Record<string, { positionId: string; phaseId: string | null; questions: string[] }>;
  questions: Record<string, { favorite: boolean }>;
  presets: Record<string, PresetFields>;
};

const position = (status: Status, ownerId: string, engagementType: string, applications: number): Position => ({
  status,
  ownerId,
  engagementType,
  title: "Sviluppatore",
  description: "Descrizione",
  experienceLevel: "",
  skills: [],
  softSkills: [],
  contractType: null,
  applications,
});
/** Every column a form can write, as a preset without it stores it */
const EMPTY_PRESET: PresetFields = {
  name: null,
  label: null,
  description: null,
  icon: null,
  questionType: null,
  instructions: null,
  focusAreas: [],
  distractorComplexity: null,
  expectedResponseLength: null,
  evaluationCriteria: [],
  language: null,
  bugType: null,
  codeComplexity: null,
  includeComments: null,
  tags: [],
  difficulty: null,
};
const seededPreset = (id: string): PresetFields => ({ ...EMPTY_PRESET, name: `preset-${id}`, label: id, icon: "Code", questionType: "open_question", instructions: "Domande brevi", difficulty: 3 });
/** posA is open with an application, posB a draft with no phase, posC closed with a phase, posD open after its last phase was removed */
const SEED: World = {
  positions: { posA: position("open", "olga", "internal", 1), posB: position("draft", "olga", "internal", 0), posC: position("closed", "piero", "external", 0), posD: position("open", "olga", "internal", 0) },
  phases: {
    ppA1: {
      positionId: "posA",
      prep: {
        version: 2,
        items: [
          { kind: "checklist", text: "Controlla i test", origin: "manual" },
          { kind: "question", text: "Come testi?", origin: "position" },
        ],
        interviewers: ["ivo"],
      },
    },
    ppA2: { positionId: "posA", prep: null },
    ppC1: { positionId: "posC", prep: null },
  },
  exercises: { exA: { positionId: "posA", phaseId: "ppA1", questions: ["q1", "q2", "q3"] }, exL: { positionId: "posB", phaseId: null, questions: ["q2", "q4"] } },
  questions: { q1: { favorite: false }, q2: { favorite: false }, q3: { favorite: true }, q4: { favorite: false } },
  presets: { p1: seededPreset("p1"), p2: seededPreset("p2") },
};
const ARCHIVES: Record<string, string> = { q1: "https://files.example.com/a.zip" };
const PHASE_ORDER: Record<string, number> = { ppA1: 1, ppA2: 2, ppC1: 1 };

// ---------------------------------------------------------------- histories

const OPS = ["prep", "edit", "delete", "status", "presetDelete", "remove", "presetCreate", "presetEdit"] as const;
type Op = (typeof OPS)[number];
const PHASE_TARGETS = ["ppA1", "ppA2", "ppC1", "missing"] as const;
const POSITION_TARGETS = ["posA", "posB", "posC", "posD", "missing"] as const;
const PRESET_TARGETS = ["p1", "p2", "missing"] as const;
const EXERCISE_TARGETS = ["exA", "exL", "missing"] as const;
const QUESTION_TARGETS = ["q1", "q2", "q3", "q4", "missing"] as const;
const VERSIONS = ["current", "stale"] as const;
const ITEM_SETS: Item[][] = [
  [
    { kind: "question", text: "Perché noi?", origin: "manual" },
    { kind: "checklist", text: "Leggi il CV", origin: "position" },
  ],
  [],
  [{ kind: "checklist", text: "no", origin: "manual" }],
];
/** The panel sent: the stored one, a new one, a disabled user, nobody, a new one with a user twice */
const PANELS = ["keep", "ivo+piero", "bina", "none", "ivo+piero+ivo"] as const;
const ENGAGEMENTS = [undefined, "internal", "external"] as const;
const OWNERS = ["olga", "piero", "bina", "ivo"] as const;
/** The edit form's fields: required ones only; every optional one; a title too short */
const EDITS = [
  { title: "  Backend  ", description: "  Nuova descrizione  " },
  { title: "Frontend", description: "", experienceLevel: "Senior", skills: ["TypeScript"], softSkills: ["Ascolto"], contractType: "  CDI  " },
  { title: "x", description: "" },
] as const;
const PRESET_NAMES = ["react-hooks", "preset-p1", "preset-p2"] as const;
/** The fields of a preset form: every one; the required ones; some optional ones with another value; the optional ones emptied */
const PRESET_FORMS = [
  {
    label: "React Hooks",
    description: "Domande sugli hook",
    icon: "Atom",
    questionType: "code_snippet",
    instructions: "Chiedi di trovare il bug",
    focusAreas: ["useEffect"],
    distractorComplexity: "complex",
    expectedResponseLength: "long",
    evaluationCriteria: ["Chiarezza", "Correttezza"],
    language: "typescript",
    bugType: "logic",
    codeComplexity: "advanced",
    includeComments: false,
    tags: ["React", "Hooks"],
    difficulty: 4,
  },
  { label: "Minimo", icon: "Code", questionType: "multiple_choice", tags: ["Base"], difficulty: 1 },
  { label: "Altro", icon: "Bug", questionType: "open_question", instructions: "Domande lunghe", includeComments: true, tags: ["Altro"], difficulty: 5 },
  {
    label: "Svuotato",
    description: "",
    icon: "Code",
    questionType: "open_question",
    instructions: "  ",
    focusAreas: [],
    distractorComplexity: "",
    expectedResponseLength: "",
    evaluationCriteria: [],
    language: "",
    bugType: "",
    codeComplexity: "",
    tags: ["Vuoto"],
    difficulty: 2,
  },
] as const;
/** A form's fields as a preset stores them: an emptied text or choice is nothing */
const storedForm = (b: number): PresetFields =>
  Object.fromEntries(Object.entries(PRESET_FORMS[b % PRESET_FORMS.length]!).map(([key, value]) => [key, typeof value === "string" && value.trim() === "" ? null : value]));
const STATUSES: Status[] = ["draft", "open", "closed"];

type Step = { op: number; target: number; who: number; a: number; b: number; c: number };
type History = { steps: Step[] };
type Command = { op: Op; target: string; who: string; a: number; b: number; c: number };
type Plan = { history: History; commands: Command[] };

const TARGETS: Record<Op, readonly string[]> = {
  prep: PHASE_TARGETS,
  edit: POSITION_TARGETS,
  delete: POSITION_TARGETS,
  status: POSITION_TARGETS,
  presetDelete: PRESET_TARGETS,
  remove: EXERCISE_TARGETS,
  presetCreate: ["new"],
  presetEdit: PRESET_TARGETS,
};

const stepArbitrary = fc.record({
  op: fc.nat(OPS.length - 1),
  target: fc.nat(4),
  who: fc.nat(ACTORS.length - 1),
  a: fc.nat(4),
  b: fc.nat(3),
  c: fc.nat(4),
});

const resolve = (history: History): Plan => ({
  history,
  commands: history.steps.map((step) => {
    const op = OPS[step.op]!;
    const targets = TARGETS[op];
    return { op, target: targets[step.target % targets.length]!, who: ACTORS[step.who]!, a: step.a, b: step.b, c: step.c };
  }),
});

/** A step by name, for the constructed histories */
const s = (op: Op, target: string, who: string, a = 0, b = 0, c = 0): Step => ({
  op: OPS.indexOf(op),
  target: TARGETS[op].indexOf(target),
  who: ACTORS.indexOf(who as (typeof ACTORS)[number]),
  a,
  b,
  c,
});

const constructed = [
  {
    name: "a phase prepared",
    enters: ["preparation saved", "first preparation", "panel kept by a default interviewer", "panel changed by a default interviewer", "stale version", "disabled interviewer", "short item", "items emptied", "panel emptied", "interviewer sent twice"],
    build: (): History => ({
      steps: [
        s("prep", "ppA1", "ivo", 0, 0, 0),
        s("prep", "ppA1", "ivo", 0, 0, 1),
        s("prep", "ppA1", "olga", 1, 0, 1),
        s("prep", "ppA1", "olga", 0, 0, 1),
        s("prep", "ppA2", "olga", 0, 0, 2),
        s("prep", "ppA2", "ada", 0, 1, 0),
        s("prep", "ppA1", "ada", 0, 2, 0),
        s("prep", "ppA1", "olga", 0, 1, 3),
        s("prep", "ppA1", "olga", 0, 0, 4),
      ],
    }),
  },
  {
    name: "a position edited and handed over",
    enters: ["position edited", "optional fields stored", "responsible transferred", "engagement locked", "engagement changed", "ineligible responsible", "short title", "former responsible refused"],
    build: (): History => ({
      steps: [s("edit", "posA", "olga", 2, 0, 0), s("edit", "posB", "olga", 2, 0, 1), s("edit", "posA", "olga", 0, 2, 0), s("edit", "posA", "olga", 0, 3, 0), s("edit", "posA", "olga", 0, 0, 2), s("edit", "posA", "olga", 0, 1, 0), s("edit", "posA", "olga", 0, 0, 0), s("edit", "posA", "piero", 0, 1, 1)],
    }),
  },
  {
    name: "a position's life",
    enters: ["opened without phases refused", "same status refused", "transition refused", "reopened", "closed", "closed without phases", "deleted with its path", "delete with applications refused", "phase of a deleted position"],
    build: (): History => ({
      steps: [s("status", "posB", "olga", 1), s("status", "posA", "olga", 1), s("status", "posA", "olga", 0), s("status", "posC", "piero", 1), s("status", "posC", "piero", 2), s("status", "posD", "olga", 2), s("delete", "posA", "olga"), s("delete", "posC", "piero"), s("prep", "ppC1", "piero"), s("status", "missing", "ada", 1)],
    }),
  },
  {
    name: "questions removed",
    enters: ["question deleted with its archive", "shared question unlinked", "favourite unlinked", "last link deleted", "preset deleted", "preset refused to a non-admin", "unknown preset", "unknown question", "unknown exercise"],
    build: (): History => ({
      steps: [
        s("remove", "exA", "olga", 0),
        s("remove", "exA", "olga", 1),
        s("remove", "exA", "olga", 2),
        s("remove", "exL", "olga", 1),
        s("remove", "exL", "olga", 4),
        s("remove", "missing", "olga", 0),
        s("presetDelete", "p1", "olga"),
        s("presetDelete", "p1", "ada"),
        s("presetDelete", "p1", "ada"),
      ],
    }),
  },
  {
    name: "a question the exercise does not hold",
    enters: ["question of another exercise", "question of no exercise"],
    build: (): History => ({ steps: [s("remove", "exA", "olga", 3), s("remove", "exL", "olga", 0), s("remove", "exA", "olga", 2), s("remove", "exA", "olga", 2)] }),
  },
  {
    name: "presets written",
    enters: ["preset created", "preset name taken by a creation", "preset name taken by an edit", "preset keeping its name", "unknown preset edited", "preset edited by a non-admin", "preset field emptied"],
    build: (): History => ({
      steps: [
        s("presetCreate", "new", "olga", 0, 0),
        s("presetCreate", "new", "ivo", 0, 1),
        s("presetCreate", "new", "ada", 1, 1),
        s("presetEdit", "p1", "ada", 1, 0),
        s("presetEdit", "p1", "ada", 2, 1),
        s("presetEdit", "p2", "ada", 2, 2),
        s("presetEdit", "missing", "ada", 0, 0),
        s("presetEdit", "p1", "olga", 1, 0),
        s("presetEdit", "p1", "ada", 1, 3),
      ],
    }),
  },
  {
    name: "a freed preset name",
    enters: ["name freed by a deletion", "preset edited"],
    build: (): History => ({
      steps: [
        s("presetDelete", "p2", "ada"),
        s("presetEdit", "p1", "ada", 2, 2),
        s("presetCreate", "new", "piero", 1, 1),
      ],
    }),
  },
];

const STATES = [...new Set(constructed.flatMap((c) => c.enters))];

const histories = {
  arbitrary: fc.record({ steps: fc.array(stepArbitrary, { minLength: 1, maxLength: 10 }) }),
  states: STATES,
  runs: 60,
  fixedSeeds: [20261213],
  constructed,
};

// ---------------------------------------------------------------- model

type Outcome = { accepted: boolean; errors: string[]; result?: unknown; cleanup: string[][] };
type Expected = { steps: Array<{ outcome: Outcome; world: World }>; states: string[] };

/** The panel a save sends, from the one stored when the panel is kept */
const panelSent = (stored: readonly string[], c: Command): string[] => {
  const panel = PANELS[c.c % PANELS.length]!;
  if (panel === "keep") return [...stored];
  if (panel === "ivo+piero") return ["ivo", "piero"];
  if (panel === "ivo+piero+ivo") return ["ivo", "piero", "ivo"];
  return panel === "bina" ? ["bina"] : [];
};

function model(plan: Plan): Expected {
  const world: World = structuredClone(SEED);
  const states = new Set<string>();
  const steps: Expected["steps"] = [];
  const organizes = (who: string, positionId: string) => who === "ada" || world.positions[positionId]?.ownerId === who;

  for (const [step, c] of plan.commands.entries()) {
    const errors: string[] = [];
    const cleanup: string[][] = [];
    let result: unknown;
    const refuse = (message: string, state?: string) => void (errors.push(message), state && states.add(state));
    switch (c.op) {
      // Preparation: current version, enabled interviewers, the phase's items and panel replaced
      case "prep": {
        const items = ITEM_SETS[c.b % ITEM_SETS.length]!;
        if (items.some((i) => i.text.trim().length < 3)) {
          refuse(SHORT_ITEM, "short item");
          break;
        }
        const phase = world.phases[c.target];
        if (!phase) {
          refuse(PHASE_NOT_FOUND, c.target === "missing" ? undefined : "phase of a deleted position");
          break;
        }
        const stored = phase.prep?.interviewers ?? [];
        const asked = panelSent(stored, c);
        const sent = [...new Set(asked)];
        const keeps = [...sent].sort().join() === [...stored].sort().join();
        // Keeping the panel is preparing; changing it is organizing
        const allowed = keeps ? organizes(c.who, phase.positionId) || stored.includes(c.who) : organizes(c.who, phase.positionId);
        if (!allowed) refuse(keeps ? PREPARER : ORGANIZER, stored.includes(c.who) ? "panel changed by a default interviewer" : undefined);
        const version = phase.prep?.version ?? 0;
        if (VERSIONS[c.a % VERSIONS.length] === "stale") refuse(CONFLICT, "stale version");
        if (sent.some((id) => !(id in USERS) || BANNED.has(id))) refuse(BAD_INTERVIEWER, "disabled interviewer");
        if (errors.length > 0) break;
        if (keeps && stored.includes(c.who)) states.add("panel kept by a default interviewer");
        states.add(phase.prep ? "preparation saved" : "first preparation");
        if (sent.length < asked.length) states.add("interviewer sent twice");
        if (items.length === 0) states.add("items emptied");
        if (sent.length === 0 && stored.length > 0) states.add("panel emptied");
        phase.prep = { version: version + 1, items: items.map((i) => ({ ...i, text: i.text.trim() })), interviewers: [...sent].sort() };
        result = { version: version + 1, positionId: phase.positionId };
        break;
      }
      // Position edit: an eligible responsible, the engagement locked by an application, the fields sent stored
      case "edit": {
        const edit = EDITS[c.c % EDITS.length]!;
        if (edit.title.trim().length < 2) {
          refuse(SHORT_TITLE, "short title");
          break;
        }
        const p = world.positions[c.target];
        if (!p) {
          refuse(POSITION_NOT_FOUND);
          break;
        }
        if (!organizes(c.who, c.target)) refuse(ORGANIZER, c.who === "olga" ? "former responsible refused" : undefined);
        const owner = OWNERS[c.b % OWNERS.length]!;
        if (BANNED.has(owner) || USERS[owner] === "interviewer") refuse(BAD_OWNER, "ineligible responsible");
        const engagement = ENGAGEMENTS[c.a % ENGAGEMENTS.length];
        if (engagement && engagement !== p.engagementType && p.applications > 0) refuse(ENGAGEMENT_LOCKED, "engagement locked");
        if (errors.length > 0) break;
        if (engagement && engagement !== p.engagementType) states.add("engagement changed");
        if (owner !== p.ownerId) states.add("responsible transferred");
        states.add("position edited");
        Object.assign(p, { title: edit.title.trim(), description: edit.description.trim() || null, ownerId: owner, ...(engagement ? { engagementType: engagement } : {}) });
        if ("skills" in edit) {
          states.add("optional fields stored");
          Object.assign(p, { experienceLevel: edit.experienceLevel, skills: [...edit.skills], softSkills: [...edit.softSkills], contractType: edit.contractType.trim() || null });
        }
        break;
      }
      // Deletion: never with applications; the path, its preparations and exercises go with it
      case "delete": {
        const p = world.positions[c.target];
        if (!p) refuse(POSITION_NOT_FOUND);
        else if (!organizes(c.who, c.target)) refuse(ORGANIZER);
        else if (p.applications > 0) refuse(HAS_APPLICATIONS, "delete with applications refused");
        if (errors.length > 0) break;
        delete world.positions[c.target];
        for (const [id, phase] of Object.entries(world.phases)) if (phase.positionId === c.target) delete world.phases[id];
        for (const [id, exercise] of Object.entries(world.exercises)) if (exercise.positionId === c.target) delete world.exercises[id];
        states.add("deleted with its path");
        break;
      }
      // Status: draft → open, open → closed, closed → open; opening needs a phase
      case "status": {
        const status = STATUSES[c.a % STATUSES.length]!;
        const p = world.positions[c.target];
        if (!p) {
          refuse(POSITION_NOT_FOUND);
          break;
        }
        if (!organizes(c.who, c.target)) refuse(ORGANIZER);
        else if (p.status === status) refuse(`La posizione è già ${STATUS_IN_SENTENCE[status]}`, "same status refused");
        else if (!{ draft: ["open"], open: ["closed"], closed: ["open"] }[p.status].includes(status))
          refuse(`Una posizione ${STATUS_IN_SENTENCE[p.status]} non può passare allo stato ${STATUS_LABEL[status]}`, "transition refused");
        else if (status === "open" && !Object.values(world.phases).some((x) => x.positionId === c.target)) refuse(NO_PHASES, "opened without phases refused");
        if (errors.length > 0) break;
        states.add(status === "closed" ? "closed" : p.status === "closed" ? "reopened" : "opened");
        if (status === "closed" && !Object.values(world.phases).some((x) => x.positionId === c.target)) states.add("closed without phases");
        p.status = status;
        result = { status };
        break;
      }
      // Preset deletion: an admin's, that preset only
      case "presetDelete": {
        if (c.who !== "ada") refuse(ADMIN_ONLY, "preset refused to a non-admin");
        else if (!world.presets[c.target]) refuse(PRESET_NOT_FOUND, "unknown preset");
        if (errors.length > 0) break;
        delete world.presets[c.target];
        states.add("preset deleted");
        break;
      }
      // Preset creation: open to everyone, the fields sent and nothing else, under a free name
      case "presetCreate": {
        const name = PRESET_NAMES[c.a % PRESET_NAMES.length]!;
        if (Object.values(world.presets).some((p) => p.name === name)) {
          refuse(PRESET_NAME_TAKEN, "preset name taken by a creation");
          break;
        }
        if (name !== "react-hooks") states.add("name freed by a deletion");
        world.presets[`new-${step}`] = { ...EMPTY_PRESET, name, ...storedForm(c.b) };
        states.add("preset created");
        result = { id: `new-${step}` };
        break;
      }
      // Preset edit: an admin's; the fields sent replace the stored ones, the others stay
      case "presetEdit": {
        const name = PRESET_NAMES[c.a % PRESET_NAMES.length]!;
        const stored = world.presets[c.target];
        if (c.who !== "ada") refuse(ADMIN_ONLY, "preset edited by a non-admin");
        else if (!stored) refuse(PRESET_NOT_FOUND, "unknown preset edited");
        else if (Object.entries(world.presets).some(([id, p]) => id !== c.target && p.name === name)) refuse(PRESET_NAME_TAKEN, "preset name taken by an edit");
        if (errors.length > 0) break;
        states.add(stored!.name === name ? "preset keeping its name" : "preset edited");
        const sent = storedForm(c.b);
        if (Object.entries(sent).some(([key, value]) => (value === null || (Array.isArray(value) && value.length === 0)) && JSON.stringify(stored![key]) !== JSON.stringify(value))) states.add("preset field emptied");
        Object.assign(stored!, { name, ...sent });
        result = { id: c.target };
        break;
      }
      // Question removal: deleted when no favourite and no other exercise holds it, else unlinked here only
      case "remove": {
        const question = QUESTION_TARGETS[c.a % QUESTION_TARGETS.length]!;
        const exercise = world.exercises[c.target];
        if (!exercise) {
          refuse(EXERCISE_NOT_FOUND, "unknown exercise");
          break;
        }
        const phase = exercise.phaseId ? world.phases[exercise.phaseId] : null;
        const editor = organizes(c.who, exercise.positionId) || (phase?.prep?.interviewers.includes(c.who) ?? false);
        if (!editor) refuse(phase ? PREPARER : ORGANIZER);
        else if (!world.questions[question]) refuse(QUESTION_NOT_FOUND, "unknown question");
        else if (!exercise.questions.includes(question))
          refuse(NOT_IN_EXERCISE, Object.values(world.exercises).some((x) => x.questions.includes(question)) ? "question of another exercise" : "question of no exercise");
        if (errors.length > 0) break;
        const elsewhere = Object.entries(world.exercises).some(([id, x]) => id !== c.target && x.questions.includes(question));
        const favorite = world.questions[question]!.favorite;
        const deleted = !favorite && !elsewhere;
        if (deleted) {
          delete world.questions[question];
          for (const x of Object.values(world.exercises)) x.questions = x.questions.filter((q) => q !== question);
          if (ARCHIVES[question]) cleanup.push([ARCHIVES[question]]);
          states.add(ARCHIVES[question] ? "question deleted with its archive" : "last link deleted");
        } else {
          exercise.questions = exercise.questions.filter((q) => q !== question);
          states.add(favorite ? "favourite unlinked" : "shared question unlinked");
        }
        result = { wasDeleted: deleted, wasFavorite: favorite, wasLinkedElsewhere: elsewhere };
        break;
      }
    }
    steps.push({ outcome: { accepted: errors.length === 0, errors, cleanup, ...(result === undefined ? {} : { result }) }, world: structuredClone(world) });
  }
  return { steps, states: [...states] };
}

// ---------------------------------------------------------------- driver

const BASE = Date.UTC(2027, 0, 1);

function seed() {
  memoryPrisma.load({
    user: Object.entries(USERS).map(([id, actor]) => ({ id, name: id, actor, banned: BANNED.has(id), emailVerified: true })),
    position: Object.entries(SEED.positions).map(([id, p]) => {
      const { applications: _applications, ...fields } = p;
      return { id, ...fields, createdBy: p.ownerId, pathTemplateId: null, createdAt: new Date(BASE) };
    }),
    positionPhase: Object.entries(SEED.phases).map(([id, x]) => ({ id, positionId: x.positionId, name: id, type: "technical", order: PHASE_ORDER[id] })),
    phasePreparation: Object.entries(SEED.phases).flatMap(([id, x]) => (x.prep ? [{ id: `prep-${id}`, positionPhaseId: id, version: x.prep.version, updatedAt: new Date(BASE) }] : [])),
    phasePreparationItem: Object.entries(SEED.phases).flatMap(([id, x]) => (x.prep?.items ?? []).map((item, order) => ({ id: `item-${id}-${order}`, preparationId: `prep-${id}`, ...item, order: order + 1 }))),
    phasePreparationInterviewer: Object.entries(SEED.phases).flatMap(([id, x]) => (x.prep?.interviewers ?? []).map((userId) => ({ id: `pi-${id}-${userId}`, preparationId: `prep-${id}`, userId }))),
    candidate: [{ id: "cA", firstName: "Anna", lastName: "Neri" }],
    application: [{ id: "appA", candidateId: "cA", positionId: "posA", stage: "in_phases", decision: null, createdAt: new Date(BASE) }],
    exercise: Object.entries(SEED.exercises).map(([id, x]) => ({ id, title: id, positionId: x.positionId, positionPhaseId: x.phaseId, timeLimit: null, createdBy: "olga", createdAt: new Date(BASE) })),
    question: Object.entries(SEED.questions).map(([id, q]) => ({ id, type: "open_question", question: id, keywords: [], options: [], isFavorite: q.favorite, archiveUrl: ARCHIVES[id] ?? null, createdBy: "olga" })),
    exerciseQuestion: Object.entries(SEED.exercises).flatMap(([id, x]) => x.questions.map((questionId, order) => ({ id: `eq-${id}-${questionId}`, exerciseId: id, questionId, order }))),
    preset: Object.entries(SEED.presets).map(([id, fields]) => ({ id, ...structuredClone(fields), isDefault: true })),
  });
}

type StepObserved = { accepted: boolean; error?: string; crash?: boolean; result?: unknown; cleanup: string[][]; ordered: boolean; world: World };

/** The presets created so far, by the step that created them */
const created = new Map<string, string>();
const presetName = (id: string) => created.get(id) ?? id;

/** The world read back; `ordered` says every preparation's items have distinct increasing orders */
function read(): { world: World; ordered: boolean } {
  const db = memoryPrisma.snapshot();
  let ordered = true;
  const prepOf = (phaseId: string): Prep | null => {
    const prep = (db.phasePreparation ?? []).find((x) => x.positionPhaseId === phaseId);
    if (!prep) return null;
    const items = (db.phasePreparationItem ?? []).filter((x) => x.preparationId === prep.id).sort((a, b) => (a.order as number) - (b.order as number));
    ordered &&= items.every((x, k) => typeof x.order === "number" && (k === 0 || x.order > (items[k - 1]!.order as number)));
    return {
      version: prep.version as number,
      items: items.map((x) => ({ kind: x.kind as Item["kind"], text: x.text as string, origin: x.origin as Item["origin"] })),
      interviewers: (db.phasePreparationInterviewer ?? []).filter((x) => x.preparationId === prep.id).map((x) => x.userId as string).sort(),
    };
  };
  const world: World = {
    positions: Object.fromEntries(
      (db.position ?? []).map((p) => [
        p.id as string,
        {
          status: p.status as Status,
          ownerId: p.ownerId as string,
          engagementType: p.engagementType as string,
          title: p.title as string,
          description: (p.description as string | null | undefined) ?? null,
          experienceLevel: p.experienceLevel as string,
          skills: p.skills as string[],
          softSkills: p.softSkills as string[],
          contractType: (p.contractType as string | null | undefined) ?? null,
          applications: (db.application ?? []).filter((a) => a.positionId === p.id).length,
        },
      ]),
    ),
    phases: Object.fromEntries((db.positionPhase ?? []).map((x) => [x.id as string, { positionId: x.positionId as string, prep: prepOf(x.id as string) }])),
    exercises: Object.fromEntries(
      (db.exercise ?? []).map((x) => [
        x.id as string,
        {
          positionId: x.positionId as string,
          phaseId: (x.positionPhaseId as string | null | undefined) ?? null,
          questions: (db.exerciseQuestion ?? []).filter((l) => l.exerciseId === x.id).sort((a, b) => (a.order as number) - (b.order as number)).map((l) => l.questionId as string),
        },
      ]),
    ),
    questions: Object.fromEntries((db.question ?? []).map((q) => [q.id as string, { favorite: q.isFavorite as boolean }])),
    presets: Object.fromEntries((db.preset ?? []).map((p) => [presetName(p.id as string), Object.fromEntries(Object.entries(EMPTY_PRESET).map(([key, empty]) => [key, p[key] ?? empty]))])),
  };
  return { world, ordered };
}

async function run(c: Command): Promise<unknown> {
  const actor = { userId: c.who, role: c.who === "ada" ? ("admin" as const) : ("user" as const) };
  switch (c.op) {
    case "prep": {
      const prep = read().world.phases[c.target]?.prep;
      const version = (prep?.version ?? 0) + (VERSIONS[c.a % VERSIONS.length] === "stale" ? 1 : 0);
      return savePhasePreparation(actor, { positionPhaseId: c.target, version, items: ITEM_SETS[c.b % ITEM_SETS.length]!, interviewerIds: panelSent(prep?.interviewers ?? [], c) });
    }
    case "edit": {
      const engagement = ENGAGEMENTS[c.a % ENGAGEMENTS.length];
      const edit = EDITS[c.c % EDITS.length]!;
      return updatePosition(actor, c.target, {
        ...structuredClone(edit),
        ownerId: OWNERS[c.b % OWNERS.length]!,
        ...(engagement ? { engagementType: engagement } : {}),
      } as Parameters<typeof updatePosition>[2]);
    }
    case "delete":
      return deletePosition(actor, c.target);
    case "status":
      return updatePositionStatus(actor, c.target, STATUSES[c.a % STATUSES.length]!);
    case "presetDelete":
      return deletePreset(actor, c.target);
    // The preset actions parse the form with these schemas before the service runs
    case "presetCreate":
      return createPreset(actor, createPresetSchema.parse({ name: PRESET_NAMES[c.a % PRESET_NAMES.length]!, ...PRESET_FORMS[c.b % PRESET_FORMS.length]! }));
    case "presetEdit":
      return updatePreset(actor, c.target, updatePresetSchema.parse({ name: PRESET_NAMES[c.a % PRESET_NAMES.length]!, ...PRESET_FORMS[c.b % PRESET_FORMS.length]! }));
    case "remove":
      return removeQuestionFromExercise(actor, c.target, QUESTION_TARGETS[c.a % QUESTION_TARGETS.length]!);
  }
}

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(BASE);
  try {
    seed();
    created.clear();
    for (const [i, c] of plan.commands.entries()) {
      cleanups.length = 0;
      let outcome: Pick<StepObserved, "accepted" | "error" | "crash" | "result"> = { accepted: true };
      const known = new Set((memoryPrisma.snapshot().preset ?? []).map((p) => p.id));
      try {
        let result = await run(c);
        for (const row of memoryPrisma.snapshot().preset ?? []) if (!known.has(row.id)) created.set(row.id as string, `new-${i}`);
        if (c.op === "presetCreate") result = { ...(result as object), id: presetName((result as { id: string }).id) };
        outcome = { accepted: true, result };
      } catch (error) {
        // A refused request reaches the user as the action layer shows it: a validation error by its first message
        const message = error instanceof ZodError ? error.issues[0]!.message : String((error as Error).message ?? error);
        outcome = { accepted: false, error: message, crash: !(error instanceof UserError) && !(error instanceof ZodError) };
      }
      observe(`step ${i}`, { ...outcome, cleanup: structuredClone(cleanups), ...read() });
    }
  } finally {
    vi.useRealTimers();
  }
}

// ---------------------------------------------------------------- checks

/** The part of the world each law speaks about */
const VIEWS = {
  preparation: (w: World) => Object.fromEntries(Object.entries(w.phases).map(([id, x]) => [id, x.prep])),
  position: (w: World) => ({ positions: w.positions, phases: Object.keys(w.phases).sort(), exercises: Object.keys(w.exercises).sort() }),
  preset: (w: World) => w.presets,
  question: (w: World) => ({ questions: w.questions, links: Object.fromEntries(Object.entries(w.exercises).map(([id, x]) => [id, x.questions])) }),
} as const;
type LawKey = keyof typeof VIEWS;
const LAWS: Record<LawKey, string> = { preparation: "preparation", position: "position", preset: "presets", question: "question removal" };
const OPS_OF: Record<LawKey, readonly Op[]> = { preparation: ["prep"], position: ["edit", "delete", "status"], preset: ["presetCreate", "presetEdit", "presetDelete"], question: ["remove"] };

/** The law's commands: acceptance, reason, result and cleanup; its part of the world after every step */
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
          (seen.accepted ? differs(`${o.checkpoint} result`, law, seen.result ?? null, want.outcome.result ?? null) : undefined) ??
          differs(`${o.checkpoint} archive cleanup`, law, seen.cleanup, want.outcome.cleanup);
        if (verdict) return verdict;
      }
      const world =
        differs(`${o.checkpoint} ${key}`, law, VIEWS[key](seen.world), VIEWS[key](want.world)) ??
        (key === "preparation" ? differs(`${o.checkpoint} item orders`, law, seen.ordered, true) : undefined);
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
const accept = (seen: StepObserved) => void Object.assign(seen, { accepted: true, error: undefined });

const common = {
  histories,
  resolve,
  model,
  reached: (_plan: Plan, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states,
  driver,
};

describe("setup commands", () => {
  oracleProperty({
    owns: ["lib/services/phase-preparations.ts#savePhasePreparation"],
    id: "setup-commands/preparation",
    ...common,
    law: {
      statement:
        "For every save of a phase's preparation: the version sent must be the stored one and every interviewer an enabled user, one sent twice counting once; a save that changes the default interviewers is the responsible's or an admin's; it replaces that phase's items, in the order sent, and its default interviewers, and returns the next version and the position; a refused save changes nothing.",
      authority: AUTHORITY,
      limits: "Two saves of the same version at the same instant are not generated.",
    },
    check: checkOf("preparation"),
    calibrations: [
      {
        name: "a stale version saved",
        law: LAWS.preparation,
        history: { constructed: "a phase prepared" },
        corrupt: (trace) => editStep(trace, 2, accept),
      },
      {
        name: "the items reordered",
        law: LAWS.preparation,
        history: { constructed: "a phase prepared" },
        corrupt: (trace) => editStep(trace, 0, (seen) => void seen.world.phases.ppA1!.prep!.items.reverse()),
      },
      {
        name: "the version not returned",
        law: LAWS.preparation,
        history: { constructed: "a phase prepared" },
        corrupt: (trace) => editStep(trace, 0, (seen) => void (seen.result = { positionId: "posA" })),
      },
    ],
  });

  oracleProperty({
    owns: [
      "lib/services/positions.ts#updatePosition",
      "lib/services/positions.ts#deletePosition",
      "lib/services/positions.ts#updatePositionStatus",
    ],
    id: "setup-commands/position",
    ...common,
    law: {
      statement:
        "For every edit, deletion and status change of a position: an edit needs an eligible responsible, stores the title, trimmed description, responsible and the optional fields sent, and keeps the engagement type once there is an application; a position with applications is never deleted, and deleting one takes its phases, preparations and exercises; a draft only opens, an open position only closes, a closed one only reopens, opening needs a phase, and it returns the new status; a refused command changes nothing.",
      authority: AUTHORITY,
      limits: "The transfer record of a new responsible is the history oracle's.",
    },
    check: checkOf("position"),
    calibrations: [
      {
        name: "the engagement changed after an application",
        law: LAWS.position,
        history: { constructed: "a position edited and handed over" },
        corrupt: (trace) => editStep(trace, 0, (seen) => void (accept(seen), (seen.world.positions.posA!.engagementType = "external"))),
      },
      {
        name: "a position with applications deleted",
        law: LAWS.position,
        history: { constructed: "a position's life" },
        corrupt: (trace) => editStep(trace, 6, (seen) => void (accept(seen), delete seen.world.positions.posA)),
      },
      {
        name: "an exercise left behind by a deletion",
        law: LAWS.position,
        history: { constructed: "a position's life" },
        corrupt: (trace) => editStep(trace, 7, (seen) => void (seen.world.exercises.exGhost = { positionId: "posC", phaseId: null, questions: [] })),
      },
    ],
  });

  oracleProperty({
    owns: [
      "lib/services/presets.ts#createPreset",
      "lib/services/presets.ts#updatePreset",
      "lib/services/presets.ts#deletePreset",
      "lib/services/presets.ts#assertNameFree",
    ],
    id: "setup-commands/presets",
    ...common,
    law: {
      statement:
        "For every accepted preset create or edit, it stores exactly the fields sent, one sent empty being emptied and an edit keeping the others, and returns the preset's id; a name another preset has is refused with \"Esiste già un preset con questo nome\"; a deletion removes only that preset; an edit or a deletion of a missing preset, or by anyone but an admin, is refused; a refused command changes nothing.",
      authority: AUTHORITY,
      limits: "Two creations of the same name at the same instant are not generated.",
    },
    check: checkOf("preset"),
    calibrations: [
      {
        name: "every preset deleted",
        law: LAWS.preset,
        history: { constructed: "questions removed" },
        corrupt: (trace) => editStep(trace, 7, (seen) => void (seen.world.presets = {})),
      },
      {
        name: "a field sent and not stored",
        law: LAWS.preset,
        history: { constructed: "presets written" },
        corrupt: (trace) => editStep(trace, 0, (seen) => void (seen.world.presets["new-0"]!.bugType = null)),
      },
      {
        name: "an emptied field keeping its old value",
        law: LAWS.preset,
        history: { constructed: "presets written" },
        corrupt: (trace) => editStep(trace, 8, (seen) => void (seen.world.presets.p1!.instructions = "Chiedi di trovare il bug")),
      },
      {
        name: "a taken name accepted",
        law: LAWS.preset,
        history: { constructed: "presets written" },
        corrupt: (trace) => editStep(trace, 1, accept),
      },
    ],
  });

  oracleProperty({
    owns: ["lib/services/questions.ts#removeQuestionFromExercise"],
    id: "setup-commands/question-removal",
    ...common,
    law: {
      statement:
        "For every question removed from an exercise: one the exercise does not hold is refused and stays; the others are deleted only when no favourite and no other exercise holds them, asking for the cleanup of their archive; otherwise only this exercise's link goes; the result says whether it was deleted, a favourite, and held elsewhere.",
      authority: AUTHORITY,
      limits: "One question carries an archive.",
    },
    check: checkOf("question"),
    calibrations: [
      {
        name: "a shared question deleted",
        law: LAWS.question,
        history: { constructed: "questions removed" },
        corrupt: (trace) => editStep(trace, 1, (seen) => void delete seen.world.questions.q2),
      },
      {
        name: "a favourite reported as deleted",
        law: LAWS.question,
        history: { constructed: "questions removed" },
        corrupt: (trace) => editStep(trace, 2, (seen) => void ((seen.result as Record<string, unknown>).wasDeleted = true)),
      },
      {
        name: "an archive left behind",
        law: LAWS.question,
        history: { constructed: "questions removed" },
        corrupt: (trace) => editStep(trace, 0, (seen) => void (seen.cleanup = [])),
      },
    ],
  });
});

describe("reads of the setup commands", () => {
  oracleProperty({
    owns: [
      "lib/services/phase-preparations.ts#savePhasePreparation",
      "lib/services/positions.ts#updatePosition",
      "lib/services/positions.ts#deletePosition",
      "lib/services/positions.ts#updatePositionStatus",
      "lib/services/presets.ts#createPreset",
      "lib/services/presets.ts#updatePreset",
      "lib/services/presets.ts#deletePreset",
      "lib/services/presets.ts#assertNameFree",
      "lib/services/questions.ts#removeQuestionFromExercise",
    ],
    ...projectedReads({ id: "setup-commands/projected-reads", histories, resolve, driver }),
    check: checkProjectedReads,
  });
});
