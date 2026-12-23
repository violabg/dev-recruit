/**
 * This oracle owns what the admin's corrections of positions, phases of the
 * path, candidates, applications, application phases, final decisions,
 * exercises and questions store and return: the rows hold exactly the values
 * entered, a deletion removes what the database removes with the row, an
 * unknown id or an invalid value is refused without a write, and the result
 * names the ids the admin actions refresh. It owns those functions of
 * lib/services/admin-corrections.ts; sessions and feedback are owned by
 * admin-corrections.oracle.test.ts.
 *
 * ```ts
 * adminUpdatePosition(db, by, "pos1", { ownerId: "ivo", … })     // → refused: an interviewer cannot be responsible; nothing changes
 * adminUpdateCandidate(db, by, "c1", { email: "c2@x.it", … })   // → refused: "Email già usata da un altro candidato"
 * adminUpdateApplication(db, by, "app2", { stage: "in_phases", … }) // → app2 in phases, its final decision cleared
 * adminUpdateDecision(db, by, "app1", { decision: null, … })     // → app1 back in phases with no decision; { applicationId: "app1", candidateId: "c1", positionId: "pos1" }
 * adminDeleteQuestion(db, by, "q1")                              // → q1 and its links gone; { questionId: "q1", exerciseIds: ["ex1", "ex2"], archiveUrl: "…" }
 * ```
 *
 * Which row does a correction touch? Every correction reads its target to
 * find the ids it returns, then writes. A read or a write that loses its
 * `where` still finds a row (the first one), so the seed holds two or more
 * rows of every table, of two positions, and the histories correct any of
 * them, in any order, including rows deleted earlier in the history.
 *
 * The laws. Values stored: after every correction every seeded row holds the
 * values the corrections so far entered for it (an empty description or
 * contract type is stored as none, an omitted optional field keeps its
 * value; a final decision sets the stage to the decision, or to 'in fasi'
 * when cleared, and the stage's date moves only when the stage changes; an application moved back to triage or 'in fasi' loses its
 * final decision; a phase outcome or a decision set or changed by the admin
 * has an author, a cleared one none, an unchanged one keeps it), a deletion
 * removes the row and every row the database removes with it, other rows
 * keep their values; a correction of an id that does not exist is refused
 * with "Elemento non trovato", a responsible who is not an enabled
 * Responsabile or Amministratore is refused, an email another candidate holds
 * is refused, and a refused correction writes nothing. Refs returned: an
 * accepted correction returns the ids of what it touched (position; phase's
 * position; candidate and the positions of its applications; application,
 * candidate and position; the application phase's id; exercise and its
 * position; question, its exercises and its archive; a deleted candidate's
 * CV). Decision by Paolo Bernardini (GitHub violabg), 2026-12-13, extending
 * the 2026-12-09 decision on sessions and feedback to every admin-corrected
 * entity.
 *
 * How the oracle knows. The model replays the corrections on a plain copy of
 * the seeded rows, with the parent of every row from the seed, so a deletion
 * removes the subtree the schema's cascades remove. The driver runs the real
 * services on the in-memory database (tests/mocks/memory-prisma.ts) and reads
 * every seeded row back after each step.
 *
 * Limits: the values come from the admin forms' schemas, which the actions
 * check before the service runs; the history entry and the transfer a
 * correction records are judged by history.oracle.test.ts, the exact date of
 * a decision by its decider law.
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

import {
  adminDeleteApplication,
  adminDeleteApplicationPhase,
  adminDeleteCandidate,
  adminDeleteExercise,
  adminDeletePosition,
  adminDeletePositionPhase,
  adminDeleteQuestion,
  adminUpdateApplication,
  adminUpdateApplicationPhase,
  adminUpdateCandidate,
  adminUpdateDecision,
  adminUpdateExercise,
  adminUpdatePosition,
  adminUpdatePositionPhase,
} from "@/lib/services/admin-corrections";
import { INVALID_OWNER_MESSAGE } from "@/lib/services/position-owner";
import { UserError } from "@/lib/services/user-error";

const AUTHORITY =
  "Decision by Paolo Bernardini (GitHub violabg), 2026-12-13: the law of the admin corrections of sessions and feedback (2026-12-09, header of lib/services/admin-corrections.ts, \"any field of any entity, in any state\") extends to every entity the admin corrects: the values stored are the values entered, and the result names what was touched";

const NOT_FOUND = "Elemento non trovato";
const DUPLICATE_EMAIL = "Email già usata da un altro candidato";
const ADMIN = "adm";

// ---------------------------------------------------------------- the seed

type Row = Record<string, unknown>;
type Table = "position" | "positionPhase" | "candidate" | "application" | "applicationPhase" | "exercise" | "exerciseQuestion" | "question";
const TABLES: Table[] = ["position", "positionPhase", "candidate", "application", "applicationPhase", "exercise", "exerciseQuestion", "question"];

/** The values a correction can write, per table; the seed gives every row all of them */
const FIELDS: Record<Table, string[]> = {
  position: ["title", "description", "ownerId", "status", "engagementType", "experienceLevel", "skills", "softSkills", "contractType"],
  positionPhase: ["name", "type"],
  candidate: ["firstName", "lastName", "email", "doNotContact", "doNotContactNote"],
  application: ["stage", "triageReasonId", "triageNote", "practicalInfo", "decision", "decisionReasonId", "decisionNote", "decisionSalary", "decisionContractType", "decisionDailyRate", "decisionDurationMonths", "decidedBy", "stageChangedAt"],
  applicationPhase: ["status", "outcome", "reasonId", "note", "decidedBy"],
  exercise: ["title", "timeLimit"],
  exerciseQuestion: [],
  question: [],
};

/** Where every seeded row hangs: a deletion removes the rows below it, as the schema's cascades do */
const PARENTS: Record<string, string[]> = {
  p11: ["pos1"], p12: ["pos1"], p21: ["pos2"],
  app1: ["pos1", "c1"], app2: ["pos1", "c2"], app3: ["pos2", "c1"],
  ap11: ["app1", "p11"], ap12: ["app1", "p12"], ap21: ["app2", "p11"], ap31: ["app3", "p21"],
  ex1: ["pos1", "p12"], ex2: ["pos2", "p21"], ex3: ["pos1"],
  eq11: ["ex1", "q1"], eq12: ["ex1", "q2"], eq21: ["ex2", "q1"],
};

const NO_DECISION = { decision: null, decisionReasonId: null, decisionNote: null, decisionSalary: null, decisionContractType: null, decisionDailyRate: null, decisionDurationMonths: null, decidedBy: null } as const;

const SEED: Record<Table, Record<string, Row>> = {
  position: {
    pos1: { title: "Sviluppatore", description: "Frontend", ownerId: "olga", status: "open", engagementType: "internal", experienceLevel: "Senior", skills: ["React"], softSkills: ["Ascolto"], contractType: "CCNL" },
    pos2: { title: "Consulente", description: null, ownerId: "piero", status: "draft", engagementType: "external", experienceLevel: null, skills: [], softSkills: [], contractType: null },
  },
  positionPhase: {
    p11: { name: "Conoscitivo", type: "screening" },
    p12: { name: "Tecnico", type: "technical" },
    p21: { name: "Tecnico", type: "technical" },
  },
  candidate: {
    c1: { firstName: "Carla", lastName: "Neri", email: "c1@x.it", doNotContact: false, doNotContactNote: null },
    c2: { firstName: "Dario", lastName: "Riva", email: "c2@x.it", doNotContact: true, doNotContactNote: "Ha chiesto di no" },
    c3: { firstName: "Elena", lastName: "Sala", email: "c3@x.it", doNotContact: false, doNotContactNote: null },
  },
  application: {
    app1: { stage: "in_phases", triageReasonId: null, triageNote: null, practicalInfo: null, ...NO_DECISION, stageChangedAt: 0 },
    app2: { stage: "hired", triageReasonId: "r1", triageNote: "Bene", practicalInfo: { expectedCompensation: 40000 }, decision: "hired", decisionReasonId: "r3", decisionNote: "Sì", decisionSalary: 45000, decisionContractType: "CCNL", decisionDailyRate: 300, decisionDurationMonths: 6, decidedBy: "olga", stageChangedAt: 0 },
    app3: { stage: "triage", triageReasonId: null, triageNote: null, practicalInfo: null, ...NO_DECISION, stageChangedAt: 0 },
  },
  applicationPhase: {
    ap11: { status: "advanced", outcome: "advance", reasonId: null, note: "Avanti", decidedBy: "olga" },
    ap12: { status: "pending", outcome: null, reasonId: null, note: null, decidedBy: null },
    ap21: { status: "stopped", outcome: "stop", reasonId: "r2", note: null, decidedBy: "olga" },
    ap31: { status: "pending", outcome: null, reasonId: null, note: null, decidedBy: null },
  },
  exercise: {
    ex1: { title: "Esercizio React", timeLimit: 45 },
    ex2: { title: "Esercizio SQL", timeLimit: null },
    ex3: { title: "Esercizio libero", timeLimit: 30 },
  },
  exerciseQuestion: { eq11: {}, eq12: {}, eq21: {} },
  question: { q1: {}, q2: {}, q3: {} },
};
const RESUME: Record<string, string | null> = { c1: "https://cv.example.com/c1.pdf", c2: null, c3: null };
/** A CV sent again with a new application, waiting for a choice: another stored file of the candidate */
const PROPOSED: Record<string, string | null> = { c1: "https://cv.example.com/c1-new.pdf", c2: "https://cv.example.com/c2-new.pdf", c3: null };
const ARCHIVE: Record<string, string | null> = { q1: "https://files.example.com/q1.zip", q2: null, q3: null };
const ids = (table: Table) => Object.keys(SEED[table]);

// ---------------------------------------------------------------- histories

const KINDS = [
  "updatePosition", "deletePosition", "updatePositionPhase", "deletePositionPhase",
  "updateCandidate", "deleteCandidate", "updateApplication", "deleteApplication",
  "updateApplicationPhase", "deleteApplicationPhase", "updateDecision",
  "updateExercise", "deleteExercise", "deleteQuestion",
] as const;
type Kind = (typeof KINDS)[number];
const TARGET_TABLE: Record<Kind, Table> = {
  updatePosition: "position", deletePosition: "position",
  updatePositionPhase: "positionPhase", deletePositionPhase: "positionPhase",
  updateCandidate: "candidate", deleteCandidate: "candidate",
  updateApplication: "application", deleteApplication: "application",
  updateApplicationPhase: "applicationPhase", deleteApplicationPhase: "applicationPhase",
  updateDecision: "application",
  updateExercise: "exercise", deleteExercise: "exercise", deleteQuestion: "question",
};

/** `target` picks a seeded row of the kind's table, or an id that never existed; `v` picks every value */
type Step = { kind: number; target: number; v: number[] };
type History = { steps: Step[] };

const stepArbitrary = fc.record({
  kind: fc.integer({ min: 0, max: KINDS.length - 1 }),
  target: fc.integer({ min: 0, max: 5 }),
  v: fc.array(fc.nat(11), { minLength: 9, maxLength: 9 }),
});
const historyArbitrary = fc.record({ steps: fc.array(stepArbitrary, { minLength: 1, maxLength: 8 }) });

const pick = <T>(list: readonly T[], n: number): T => list[n % list.length]!;

const OWNERS = ["olga", "piero", ADMIN, "ivo", "ban", "ghost"] as const;
const ELIGIBLE = new Set<string>(["olga", "piero", ADMIN]);

type Correction = { kind: Kind; id: string; input?: Row };
type Plan = { history: History; corrections: Correction[] };

function inputOf(kind: Kind, v: number[]): Row | undefined {
  switch (kind) {
    case "updatePosition":
      return {
        title: pick(["Sviluppatore", "Analista"], v[0]!),
        description: pick([null, "", "Backend"], v[1]!),
        ownerId: pick(OWNERS, v[2]!),
        status: pick(["draft", "open", "closed"], v[3]!),
        engagementType: pick(["internal", "external"], v[4]!),
        experienceLevel: pick([undefined, "", "Junior"], v[5]!),
        skills: pick([undefined, [], ["Go", "SQL"]], v[6]!),
        softSkills: pick([undefined, [], ["Sintesi"]], v[7]!),
        contractType: pick([undefined, "", "Partita IVA"], v[8]!),
      };
    case "updatePositionPhase":
      return { name: pick(["Tecnico", "Finale con il team"], v[0]!), type: pick(["screening", "technical", "final"], v[1]!) };
    case "updateCandidate":
      return {
        firstName: pick(["Carla", "Bianca"], v[0]!),
        lastName: pick(["Neri", "Rossi"], v[1]!),
        email: pick(["c1@x.it", "c2@x.it", "c3@x.it", "nuova@x.it"], v[2]!),
        doNotContact: v[3]! % 2 === 0,
        doNotContactNote: pick([null, "Non contattare"], v[4]!),
      };
    case "updateApplication":
      return {
        stage: pick(["triage", "in_phases", "hired", "engaged", "rejected"], v[0]!),
        triageReasonId: pick([null, "r1"], v[1]!),
        triageNote: pick([null, "Profilo adatto"], v[2]!),
        practicalInfo: pick([null, { expectedCompensation: 42000, noticePeriod: "1 mese", workMode: "remote" }], v[3]!),
      };
    case "updateApplicationPhase":
      return {
        status: pick(["pending", "session_planned", "awaiting_decision", "advanced", "stopped"], v[0]!),
        outcome: pick([null, "advance", "stop"], v[1]!),
        reasonId: pick([null, "r2"], v[2]!),
        note: pick([null, "Nota", "Avanti"], v[3]!),
      };
    case "updateDecision":
      return {
        decision: pick([null, "hired", "engaged", "rejected"], v[0]!),
        decisionReasonId: pick([null, "r3"], v[1]!),
        decisionNote: pick([null, "Sì"], v[2]!),
        decisionSalary: pick([null, 45000, 50000], v[3]!),
        decisionContractType: pick([null, "CCNL"], v[4]!),
        decisionDailyRate: pick([null, 300], v[5]!),
        decisionDurationMonths: pick([null, 6], v[6]!),
      };
    case "updateExercise":
      return { title: pick(["Esercizio React", "Esercizio Node"], v[0]!), timeLimit: pick([null, 30, 90], v[1]!) };
    default:
      return undefined;
  }
}

function resolve(history: History): Plan {
  return {
    history,
    corrections: history.steps.map((step) => {
      const kind = KINDS[step.kind]!;
      const list = ids(TARGET_TABLE[kind]);
      return { kind, id: list[step.target] ?? `missing-${TARGET_TABLE[kind]}`, input: inputOf(kind, step.v) };
    }),
  };
}

const step = (kind: Kind, target: number, v: number[] = []): Step => ({
  kind: KINDS.indexOf(kind),
  target,
  v: [...v, 0, 0, 0, 0, 0, 0, 0, 0, 0].slice(0, 9),
});

const constructed = [
  {
    name: "second position corrected",
    enters: ["row other than the first corrected", "responsible changed", "empty text stored as none", "optional field kept"],
    build: (): History => ({ steps: [step("updatePosition", 1, [1, 1, 0, 2, 0, 0, 0, 0, 0]), step("updatePosition", 0, [0, 2, 2, 1, 1, 2, 2, 2, 2])] }),
  },
  {
    name: "responsible refused",
    enters: ["ineligible responsible refused"],
    build: (): History => ({ steps: [step("updatePosition", 1, [0, 0, 3]), step("updatePosition", 0, [0, 0, 4]), step("updatePosition", 0, [0, 0, 5])] }),
  },
  {
    name: "candidates corrected and deleted",
    enters: ["duplicate email refused", "email of a deleted candidate reused", "candidate deleted with its applications", "row other than the first corrected"],
    build: (): History => ({ steps: [step("updateCandidate", 2, [1, 1, 1, 1, 1]), step("deleteCandidate", 1), step("updateCandidate", 2, [1, 1, 1, 0, 0]), step("deleteCandidate", 0)] }),
  },
  {
    name: "application reopened and decided",
    enters: ["decision cleared by a reopened stage", "decision set", "decision cleared", "decision kept as it was", "stage kept, its date too"],
    build: (): History => ({
      steps: [
        step("updateApplication", 1, [1, 1, 1, 1]),
        step("updateDecision", 2, [2, 1, 1, 1, 1, 1, 1]),
        step("updateDecision", 2, [2, 1, 1, 1, 1, 1, 1]),
        step("updateDecision", 2, [0]),
        step("updateApplication", 0, [1, 1]),
      ],
    }),
  },
  {
    name: "decisions of the responsible kept",
    enters: ["decision of the responsible kept as it was", "outcome of the responsible kept as it was"],
    build: (): History => ({ steps: [step("updateDecision", 1, [1, 1, 1, 1, 1, 1, 1]), step("updateApplicationPhase", 2, [4, 2, 1, 0])] }),
  },
  {
    name: "application phases corrected",
    enters: ["phase outcome set", "phase outcome cleared", "phase outcome kept as it was", "row other than the first corrected"],
    build: (): History => ({
      steps: [step("updateApplicationPhase", 3, [3, 1, 0, 1]), step("updateApplicationPhase", 2, [2, 0, 0, 0]), step("updateApplicationPhase", 0, [3, 1, 0, 2])],
    }),
  },
  {
    name: "deletions down the tree",
    enters: ["phase of the path deleted with what hangs on it", "exercise deleted with its links", "question deleted with its links", "correction of a deleted row refused", "application deleted with its phases"],
    build: (): History => ({
      steps: [
        step("deleteExercise", 0),
        step("deleteQuestion", 0),
        step("deletePositionPhase", 1),
        step("deleteApplicationPhase", 0),
        step("deleteApplication", 2),
        step("updateExercise", 0, [1, 2]),
        step("deleteQuestion", 0),
      ],
    }),
  },
  {
    name: "position deleted",
    enters: ["position deleted with everything below it", "correction of a deleted row refused"],
    build: (): History => ({ steps: [step("deletePosition", 0), step("updateApplication", 0, [1]), step("updateExercise", 2), step("updatePositionPhase", 2, [1, 2])] }),
  },
  {
    name: "ids that never existed",
    enters: ["unknown id refused"],
    build: (): History => ({ steps: KINDS.slice(0, 7).map((kind) => step(kind, 5)) }),
  },
  {
    name: "more ids that never existed",
    enters: ["unknown id refused"],
    build: (): History => ({ steps: KINDS.slice(7).map((kind) => step(kind, 5)) }),
  },
];

const STATES = [
  "row other than the first corrected",
  "responsible changed",
  "empty text stored as none",
  "optional field kept",
  "ineligible responsible refused",
  "duplicate email refused",
  "email of a deleted candidate reused",
  "candidate deleted with its applications",
  "decision cleared by a reopened stage",
  "decision set",
  "decision cleared",
  "decision kept as it was",
  "decision of the responsible kept as it was",
  "outcome of the responsible kept as it was",
  "stage kept, its date too",
  "phase outcome set",
  "phase outcome cleared",
  "phase outcome kept as it was",
  "phase of the path deleted with what hangs on it",
  "exercise deleted with its links",
  "question deleted with its links",
  "application deleted with its phases",
  "position deleted with everything below it",
  "correction of a deleted row refused",
  "unknown id refused",
];

const histories = { arbitrary: historyArbitrary, states: STATES, runs: 80, fixedSeeds: [20261213], constructed };

// ---------------------------------------------------------------- model

type Rows = Record<Table, Record<string, Row | null>>;
type StepExpected = { accepted: boolean; error?: string; refs?: Row; rows: Rows };
type Expected = { steps: StepExpected[]; states: string[] };

const clone = <T>(value: T): T => structuredClone(value);

/** The moment of the n-th correction of a history */
const T0 = Date.UTC(2026, 11, 13, 9);
const timeOf = (index: number) => T0 + (index + 1) * 60_000;

/** The row and every seeded row below it, as the cascades remove them */
function subtree(root: string): string[] {
  const below = Object.keys(PARENTS).filter((id) => PARENTS[id]!.includes(root));
  return [root, ...below.flatMap(subtree)];
}

const positionOf = (id: string): string => (id.startsWith("pos") ? id : positionOf(PARENTS[id]![0]!));
const candidateOf = (applicationId: string) => PARENTS[applicationId]![1]!;
const sorted = (list: string[]) => [...list].sort();

const sameDecision = (current: Row, input: Row) => Object.keys(input).every((key) => current[key] === input[key]);

function model(plan: Plan): Expected {
  const rows = Object.fromEntries(TABLES.map((t) => [t, clone(SEED[t]) as Record<string, Row | null>])) as Rows;
  const states = new Set<string>();
  const steps: StepExpected[] = [];
  const alive = (table: Table, id: string) => rows[table][id] != null;
  const liveIds = (table: Table) => ids(table).filter((id) => alive(table, id));
  const refuse = (error: string) => steps.push({ accepted: false, error, rows: clone(rows) });
  const remove = (root: string) => {
    for (const id of subtree(root)) for (const t of TABLES) if (id in rows[t]) rows[t][id] = null;
  };
  const applicationRefs = (applicationId: string) => ({ applicationId, candidateId: candidateOf(applicationId), positionId: positionOf(applicationId) });

  for (const [index, c] of plan.corrections.entries()) {
    const now = timeOf(index);
    const table = TARGET_TABLE[c.kind];
    if (!alive(table, c.id)) {
      states.add(c.id.startsWith("missing") ? "unknown id refused" : "correction of a deleted row refused");
      refuse(NOT_FOUND);
      continue;
    }
    if (c.id !== ids(table)[0]) states.add("row other than the first corrected");
    const row = rows[table][c.id]!;
    const input = c.input ?? {};
    let refs: Row | undefined;

    switch (c.kind) {
      case "updatePosition": {
        if (!ELIGIBLE.has(input.ownerId as string)) {
          states.add("ineligible responsible refused");
          refuse(INVALID_OWNER_MESSAGE);
          continue;
        }
        if (input.ownerId !== row.ownerId) states.add("responsible changed");
        const kept = ["experienceLevel", "skills", "softSkills", "contractType"].filter((key) => input[key] === undefined);
        if (kept.length) states.add("optional field kept");
        if (input.description === "" || input.contractType === "") states.add("empty text stored as none");
        rows.position[c.id] = {
          ...row,
          title: input.title,
          description: input.description || null,
          ownerId: input.ownerId,
          status: input.status,
          engagementType: input.engagementType,
          ...(input.experienceLevel !== undefined ? { experienceLevel: input.experienceLevel } : {}),
          ...(input.skills !== undefined ? { skills: input.skills } : {}),
          ...(input.softSkills !== undefined ? { softSkills: input.softSkills } : {}),
          ...(input.contractType !== undefined ? { contractType: input.contractType || null } : {}),
        };
        break;
      }
      case "deletePosition":
        states.add("position deleted with everything below it");
        remove(c.id);
        break;
      case "updatePositionPhase":
        rows.positionPhase[c.id] = { ...row, ...input };
        refs = { positionId: positionOf(c.id) };
        break;
      case "deletePositionPhase":
        if (subtree(c.id).some((id) => id !== c.id && (alive("applicationPhase", id) || alive("exercise", id)))) states.add("phase of the path deleted with what hangs on it");
        remove(c.id);
        refs = { positionId: positionOf(c.id) };
        break;
      case "updateCandidate":
      case "deleteCandidate": {
        const positionIds = sorted(liveIds("application").filter((a) => candidateOf(a) === c.id).map(positionOf));
        if (c.kind === "deleteCandidate") {
          if (positionIds.length) states.add("candidate deleted with its applications");
          remove(c.id);
          refs = { candidateId: c.id, positionIds, resumeUrls: [RESUME[c.id], PROPOSED[c.id]].filter((url) => url != null).sort() };
          break;
        }
        const holder = liveIds("candidate").find((id) => id !== c.id && rows.candidate[id]!.email === input.email);
        if (holder) {
          states.add("duplicate email refused");
          refuse(DUPLICATE_EMAIL);
          continue;
        }
        if (ids("candidate").some((id) => id !== c.id && !alive("candidate", id) && SEED.candidate[id]!.email === input.email)) {
          states.add("email of a deleted candidate reused");
        }
        rows.candidate[c.id] = { ...row, ...input };
        refs = { candidateId: c.id, positionIds };
        break;
      }
      case "updateApplication": {
        const reopened = row.decision !== null && (input.stage === "triage" || input.stage === "in_phases");
        if (reopened) states.add("decision cleared by a reopened stage");
        rows.application[c.id] = { ...row, ...input, ...(reopened ? NO_DECISION : {}), stageChangedAt: input.stage === row.stage ? row.stageChangedAt : now };
        if (input.stage === row.stage) states.add("stage kept, its date too");
        refs = applicationRefs(c.id);
        break;
      }
      case "deleteApplication":
        if (subtree(c.id).some((id) => id !== c.id && alive("applicationPhase", id))) states.add("application deleted with its phases");
        remove(c.id);
        refs = applicationRefs(c.id);
        break;
      case "updateApplicationPhase": {
        const decision = { outcome: input.outcome, reasonId: input.reasonId, note: input.note };
        const kept = sameDecision(row, decision);
        states.add(kept ? "phase outcome kept as it was" : input.outcome === null ? "phase outcome cleared" : "phase outcome set");
        if (kept && row.decidedBy !== ADMIN) states.add("outcome of the responsible kept as it was");
        rows.applicationPhase[c.id] = { ...row, ...input, decidedBy: kept ? row.decidedBy : input.outcome === null ? null : ADMIN };
        refs = { ...applicationRefs(PARENTS[c.id]![0]!), applicationPhaseId: c.id };
        break;
      }
      case "deleteApplicationPhase":
        remove(c.id);
        refs = { ...applicationRefs(PARENTS[c.id]![0]!), applicationPhaseId: c.id };
        break;
      case "updateDecision": {
        const kept = sameDecision(row, input);
        states.add(kept ? "decision kept as it was" : input.decision === null ? "decision cleared" : "decision set");
        const stage = input.decision ?? "in_phases";
        if (kept && row.decidedBy !== ADMIN) states.add("decision of the responsible kept as it was");
        rows.application[c.id] = { ...row, ...input, stage, decidedBy: kept ? row.decidedBy : input.decision === null ? null : ADMIN, stageChangedAt: stage === row.stage ? row.stageChangedAt : now };
        refs = applicationRefs(c.id);
        break;
      }
      case "updateExercise":
        rows.exercise[c.id] = { ...row, ...input };
        refs = { exerciseId: c.id, positionId: positionOf(c.id) };
        break;
      case "deleteExercise":
        if (subtree(c.id).some((id) => id !== c.id && alive("exerciseQuestion", id))) states.add("exercise deleted with its links");
        remove(c.id);
        refs = { exerciseId: c.id, positionId: positionOf(c.id) };
        break;
      case "deleteQuestion": {
        const exerciseIds = sorted(liveIds("exerciseQuestion").filter((eq) => PARENTS[eq]![1] === c.id).map((eq) => PARENTS[eq]![0]!));
        if (exerciseIds.length) states.add("question deleted with its links");
        remove(c.id);
        refs = { questionId: c.id, exerciseIds, archiveUrl: ARCHIVE[c.id] };
        break;
      }
    }
    steps.push({ accepted: true, refs, rows: clone(rows) });
  }
  return { steps, states: [...states] };
}

// ---------------------------------------------------------------- driver

function seed() {
  const withId = (table: Table, extra: (id: string) => Row) =>
    ids(table).map((id) => {
      const values = SEED[table][id]!;
      return { id, ...values, ...("stageChangedAt" in values ? { stageChangedAt: new Date(0) } : {}), ...("decidedBy" in values ? { decidedAt: values.decidedBy ? new Date(0) : null } : {}), ...extra(id) };
    });
  memoryPrisma.load({
    user: [
      { id: ADMIN, name: "Ada", actor: "admin", banned: false, emailVerified: true },
      { id: "olga", name: "Olga", actor: "owner", banned: false },
      { id: "piero", name: "Piero", actor: "owner", banned: false },
      { id: "ivo", name: "Ivo", actor: "interviewer", banned: false },
      { id: "ban", name: "Bruno", actor: "owner", banned: true },
    ],
    position: withId("position", () => ({ createdAt: new Date(0) })),
    positionPhase: withId("positionPhase", (id) => ({ positionId: PARENTS[id]![0], order: Number(id.slice(-1)) })),
    candidate: withId("candidate", (id) => ({ resumeUrl: RESUME[id], proposedResumeUrl: PROPOSED[id] })),
    application: withId("application", (id) => ({ positionId: PARENTS[id]![0], candidateId: PARENTS[id]![1], createdAt: new Date(0), practicalInfo: SEED.application[id]!.practicalInfo })),
    applicationPhase: withId("applicationPhase", (id) => ({ applicationId: PARENTS[id]![0], positionPhaseId: PARENTS[id]![1] })),
    exercise: withId("exercise", (id) => ({ positionId: PARENTS[id]![0], positionPhaseId: PARENTS[id]![1] ?? null, createdBy: "olga" })),
    exerciseQuestion: withId("exerciseQuestion", (id) => ({ exerciseId: PARENTS[id]![0], questionId: PARENTS[id]![1], order: 1 })),
    question: withId("question", (id) => ({ type: "codebase", question: id, archiveUrl: ARCHIVE[id] })),
  });
}

function readRows(): Rows {
  const db = memoryPrisma.snapshot();
  const read = (table: Table, id: string): Row | null => {
    const row = db[table]?.find((x) => x.id === id);
    if (!row) return null;
    return Object.fromEntries(FIELDS[table].map((key) => [key, row[key] instanceof Date ? (row[key] as Date).getTime() : (row[key] ?? null)]));
  };
  return Object.fromEntries(TABLES.map((t) => [t, Object.fromEntries(ids(t).map((id) => [id, read(t, id)]))])) as Rows;
}

type Client = Parameters<typeof adminDeletePosition>[0];
const admin = memoryPrisma.client as unknown as Client;
/** Every correction is an admin's, with a reason (judged by history.oracle.test.ts) */
const BY = { actor: { userId: ADMIN, role: "admin" as const }, reason: "Correzione" };

async function apply(c: Correction): Promise<unknown> {
  /** The inputs are the forms' values, typed by the model above */
  const input = c.input as never;
  switch (c.kind) {
    case "updatePosition": return adminUpdatePosition(admin, BY, c.id, input);
    case "deletePosition": return adminDeletePosition(admin, BY, c.id);
    case "updatePositionPhase": return adminUpdatePositionPhase(admin, BY, c.id, input);
    case "deletePositionPhase": return adminDeletePositionPhase(admin, BY, c.id);
    case "updateCandidate": return adminUpdateCandidate(admin, BY, c.id, input);
    case "deleteCandidate": return adminDeleteCandidate(admin, BY, c.id);
    case "updateApplication": return adminUpdateApplication(admin, BY, c.id, input);
    case "deleteApplication": return adminDeleteApplication(admin, BY, c.id);
    case "updateApplicationPhase": return adminUpdateApplicationPhase(admin, BY, c.id, input);
    case "deleteApplicationPhase": return adminDeleteApplicationPhase(admin, BY, c.id);
    case "updateDecision": return adminUpdateDecision(admin, BY, c.id, input);
    case "updateExercise": return adminUpdateExercise(admin, BY, c.id, input);
    case "deleteExercise": return adminDeleteExercise(admin, BY, c.id);
    case "deleteQuestion": return adminDeleteQuestion(admin, BY, c.id);
  }
}

/** A list of ids in the result is a set: its order is not a promise */
function refsOf(result: unknown): Row | undefined {
  if (result === undefined) return undefined;
  return Object.fromEntries(Object.entries(result as Row).map(([key, value]) => [key, Array.isArray(value) ? sorted(value as string[]) : value]));
}

type StepObserved = { accepted: boolean; error?: string; crash?: boolean; refs?: Row; rows: Rows };

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    await replay(plan, observe);
  } finally {
    vi.useRealTimers();
  }
}

async function replay(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  seed();
  for (const [i, c] of plan.corrections.entries()) {
    vi.setSystemTime(timeOf(i));
    let outcome: Omit<StepObserved, "rows">;
    try {
      outcome = { accepted: true, refs: refsOf(await apply(c)) };
    } catch (error) {
      outcome = { accepted: false, error: String((error as Error).message ?? error), crash: !(error instanceof UserError) };
    }
    observe(`step ${i}`, { ...outcome, rows: readRows() });
  }
}

// ---------------------------------------------------------------- checks

const stepsOf = (trace: ReadonlyArray<Observation>) =>
  trace.filter((o) => o.checkpoint.startsWith("step ")).map((o) => ({ checkpoint: o.checkpoint, index: Number(o.checkpoint.slice(5)), seen: o.value as StepObserved }));

const LAW_VALUES = "values stored";
function checkValues(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  for (const { checkpoint, index, seen } of stepsOf(trace)) {
    const want = expected.steps[index]!;
    if (seen.crash) return violation(checkpoint, `crashed: ${seen.error}`, LAW_VALUES);
    const verdict =
      differs(`${checkpoint} accepted`, LAW_VALUES, seen.accepted, want.accepted) ??
      differs(`${checkpoint} error`, LAW_VALUES, seen.error, want.error) ??
      TABLES.map((t) => differs(`${checkpoint} ${t}`, LAW_VALUES, seen.rows[t], want.rows[t])).find(Boolean);
    if (verdict) return verdict;
  }
  return pass;
}

const LAW_REFS = "refs returned";
function checkRefs(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  for (const { checkpoint, index, seen } of stepsOf(trace)) {
    const want = expected.steps[index]!;
    if (seen.crash) return violation(checkpoint, `crashed: ${seen.error}`, LAW_REFS);
    if (!want.accepted) continue;
    const verdict = differs(`${checkpoint} accepted`, LAW_REFS, seen.accepted, true) ?? differs(`${checkpoint} refs`, LAW_REFS, seen.refs, want.refs);
    if (verdict) return verdict;
  }
  return pass;
}

// ---------------------------------------------------------------- calibrations

const editStep = (trace: ReadonlyArray<Observation>, index: number, edit: (seen: StepObserved) => StepObserved) =>
  trace.map((o) => (o.checkpoint === `step ${index}` ? { ...o, value: edit(o.value as StepObserved) } : o));
const editRow = (table: Table, id: string, edit: (row: Row | null) => Row | null) => (seen: StepObserved): StepObserved => ({
  ...seen,
  rows: { ...seen.rows, [table]: { ...seen.rows[table], [id]: edit(seen.rows[table][id] ?? null) } },
});

const common = {
  histories,
  resolve,
  model: (plan: Plan) => model(plan),
  reached: (_plan: Plan, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states,
  driver,
};

describe("admin corrections of positions, candidates, applications, exercises and questions", () => {
  oracleProperty({
    ...common,
    owns: [
    "lib/services/admin-corrections.ts#adminUpdatePosition",
    "lib/services/admin-corrections.ts#adminDeletePosition",
    "lib/services/admin-corrections.ts#adminUpdatePositionPhase",
    "lib/services/admin-corrections.ts#adminDeletePositionPhase",
    "lib/services/admin-corrections.ts#adminUpdateCandidate",
    "lib/services/admin-corrections.ts#adminDeleteCandidate",
    "lib/services/admin-corrections.ts#adminUpdateApplication",
    "lib/services/admin-corrections.ts#adminDeleteApplication",
    "lib/services/admin-corrections.ts#adminUpdateApplicationPhase",
    "lib/services/admin-corrections.ts#adminDeleteApplicationPhase",
    "lib/services/admin-corrections.ts#adminUpdateDecision",
    "lib/services/admin-corrections.ts#adminUpdateExercise",
    "lib/services/admin-corrections.ts#adminDeleteExercise",
    "lib/services/admin-corrections.ts#adminDeleteQuestion",
  ],
    id: "admin-entities/values",
    law: {
      statement:
        "For every admin correction of a position, a phase of the path, a candidate, an application, an application phase, a final decision, an exercise or a question: every seeded row holds the values the corrections so far entered for it (empty description or contract type stored as none, omitted optional fields kept, the stage following the final decision, the stage's date moving only when the stage changes, a decision cleared when the stage goes back to triage or 'in fasi', a phase outcome or decision set or changed has an author, a cleared one none, an unchanged one keeps it); a deletion removes the row and what the database removes with it; other rows keep their values; an unknown id, a responsible who is not an enabled Responsabile or Amministratore, or an email another candidate holds is refused and writes nothing.",
      authority: AUTHORITY,
      limits: "Values the admin forms' schemas accept; the history entry, the transfer and the decision's date are judged by history.oracle.test.ts.",
    },
    check: checkValues,
    calibrations: [
      {
        name: "the first position written instead",
        law: LAW_VALUES,
        history: { constructed: "second position corrected" },
        corrupt: (trace) => editStep(trace, 0, (seen) => editRow("position", "pos2", () => SEED.position.pos2!)(editRow("position", "pos1", () => seen.rows.position.pos2!)(seen))),
      },
      {
        name: "the applications survive their candidate",
        law: LAW_VALUES,
        history: { constructed: "candidates corrected and deleted" },
        corrupt: (trace) => editStep(trace, 1, editRow("application", "app2", () => SEED.application.app2!)),
      },
      {
        name: "a reopened stage keeps the decision",
        law: LAW_VALUES,
        history: { constructed: "application reopened and decided" },
        corrupt: (trace) => editStep(trace, 0, editRow("application", "app2", (row) => ({ ...row, decision: "hired" }))),
      },
      {
        name: "an interviewer accepted as responsible",
        law: LAW_VALUES,
        history: { constructed: "responsible refused" },
        corrupt: (trace) => editStep(trace, 0, (seen) => ({ ...seen, accepted: true, error: undefined })),
      },
    ],
  });

  oracleProperty({
    ...common,
    owns: [
    "lib/services/admin-corrections.ts#adminUpdatePosition",
    "lib/services/admin-corrections.ts#adminDeletePosition",
    "lib/services/admin-corrections.ts#adminUpdatePositionPhase",
    "lib/services/admin-corrections.ts#adminDeletePositionPhase",
    "lib/services/admin-corrections.ts#adminUpdateCandidate",
    "lib/services/admin-corrections.ts#adminDeleteCandidate",
    "lib/services/admin-corrections.ts#adminUpdateApplication",
    "lib/services/admin-corrections.ts#adminDeleteApplication",
    "lib/services/admin-corrections.ts#adminUpdateApplicationPhase",
    "lib/services/admin-corrections.ts#adminDeleteApplicationPhase",
    "lib/services/admin-corrections.ts#adminUpdateDecision",
    "lib/services/admin-corrections.ts#adminUpdateExercise",
    "lib/services/admin-corrections.ts#adminDeleteExercise",
    "lib/services/admin-corrections.ts#adminDeleteQuestion",
  ],
    id: "admin-entities/refs",
    law: {
      statement:
        "For every accepted admin correction of a phase of the path, a candidate, an application, an application phase, a final decision, an exercise or a question, the result names what it touched: the phase's position; the candidate and the positions of its applications (and every stored CV of a deleted one, the current and the proposed); the application, its candidate and position (and the application phase's id); the exercise and its position; the question, the exercises that held it and its archive.",
      authority: AUTHORITY,
      limits: "The cache refresh the actions make from these ids is not driven here; a position's correction returns nothing, its action knows the id.",
    },
    check: checkRefs,
    calibrations: [
      {
        name: "refs of the first application",
        law: LAW_REFS,
        history: { constructed: "application reopened and decided" },
        corrupt: (trace) => editStep(trace, 0, (seen) => ({ ...seen, refs: { applicationId: "app1", candidateId: "c1", positionId: "pos1" } })),
      },
      {
        name: "a question's exercises forgotten",
        law: LAW_REFS,
        history: { constructed: "deletions down the tree" },
        corrupt: (trace) => editStep(trace, 1, (seen) => ({ ...seen, refs: { ...seen.refs, exerciseIds: [] } })),
      },
    ],
  });
});

describe("reads of admin-entities", () => {
  oracleProperty({
    owns: [
      "lib/services/admin-corrections.ts#adminDeleteApplication",
      "lib/services/admin-corrections.ts#adminDeleteApplicationPhase",
      "lib/services/admin-corrections.ts#adminDeleteCandidate",
      "lib/services/admin-corrections.ts#adminDeleteExercise",
      "lib/services/admin-corrections.ts#adminDeletePosition",
      "lib/services/admin-corrections.ts#adminDeletePositionPhase",
      "lib/services/admin-corrections.ts#adminDeleteQuestion",
      "lib/services/admin-corrections.ts#adminUpdateApplication",
      "lib/services/admin-corrections.ts#adminUpdateApplicationPhase",
      "lib/services/admin-corrections.ts#adminUpdateCandidate",
      "lib/services/admin-corrections.ts#adminUpdateDecision",
      "lib/services/admin-corrections.ts#adminUpdateExercise",
      "lib/services/admin-corrections.ts#adminUpdatePosition",
      "lib/services/admin-corrections.ts#adminUpdatePositionPhase",
    ],
    ...projectedReads({
      id: "admin-entities/projected-reads",
      histories,
      resolve,
      driver,
      wholeRows: { "lib/services/history.ts#rowsOf": "records every column of the rows a correction can change, so undo can restore them" },
    }),
    check: checkProjectedReads,
  });
});
