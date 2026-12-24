/**
 * An in-memory stand-in for the Prisma client, for tests that drive the real
 * services through whole histories instead of mocking each call. It answers
 * the query shapes those services use: where (scalars, `in`, `notIn`, `not`,
 * `gt`/`gte`/`lt`/`lte`, also against another column (`client.model.fields.x`),
 * compound unique keys, to-one relation filters,
 * `some`/`none`/`every`), select with nested relations, `where`/`orderBy` on
 * to-many selects and `_count`, orderBy on a field or a to-one relation's
 * field, `distinct`, nested `create` (to-many and to-one), `{ increment }`, `upsert`,
 * `createMany`, `@updatedAt` stamps, the compound unique keys listed in UNIQUE, and `$transaction`, which rolls back when its callback throws (the array
 * form runs its operations in order and keeps what they wrote). A delete cascades as the
 * schema's `onDelete: Cascade` relations do.
 *
 * Only the models and relations declared in RELATIONS exist; a relation it
 * does not know is an error, never a silent empty answer.
 */

import type { Database } from "@/lib/db";
import { databaseOver, NoRowError } from "./memory-db";

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;

type Relation = {
  model: string;
  kind: "one" | "many";
  /** Field on this row */
  local: string;
  /** Field on the related row that matches `local` */
  foreign: string;
};

const one = (model: string, local: string, foreign = "id"): Relation => ({ model, kind: "one", local, foreign });
const many = (model: string, foreign: string): Relation => ({ model, kind: "many", local: "id", foreign });
const reverseOne = (model: string, foreign: string): Relation => ({ model, kind: "one", local: "id", foreign });

const RELATIONS: Record<string, Record<string, Relation>> = {
  user: {
    accounts: many("account", "userId"),
  },
  account: {
    user: one("user", "userId"),
  },
  session: {},
  candidate: {
    applications: many("application", "candidateId"),
  },
  evaluation: {
    exerciseAttempt: one("exerciseAttempt", "exerciseAttemptId"),
  },
  reason: {},
  position: {
    owner: one("user", "ownerId"),
    phases: many("positionPhase", "positionId"),
    applications: many("application", "positionId"),
  },
  positionPhase: {
    position: one("position", "positionId"),
    exercises: many("exercise", "positionPhaseId"),
    preparation: reverseOne("phasePreparation", "positionPhaseId"),
    applicationPhases: many("applicationPhase", "positionPhaseId"),
  },
  phasePreparation: {
    items: many("phasePreparationItem", "preparationId"),
    interviewers: many("phasePreparationInterviewer", "preparationId"),
  },
  phasePreparationItem: {},
  phasePreparationInterviewer: {},
  exercise: {
    exerciseQuestions: many("exerciseQuestion", "exerciseId"),
  },
  exerciseQuestion: {
    exercise: one("exercise", "exerciseId"),
    question: one("question", "questionId"),
  },
  question: {
    exerciseQuestions: many("exerciseQuestion", "questionId"),
  },
  preset: {},
  referenceData: {},
  application: {
    candidate: one("candidate", "candidateId"),
    position: one("position", "positionId"),
    phases: many("applicationPhase", "applicationId"),
    triageReason: one("reason", "triageReasonId"),
    decisionReason: one("reason", "decisionReasonId"),
    triager: one("user", "triagedBy"),
    decider: one("user", "decidedBy"),
  },
  applicationPhase: {
    application: one("application", "applicationId"),
    positionPhase: one("positionPhase", "positionPhaseId"),
    sessions: many("phaseSession", "applicationPhaseId"),
    reason: one("reason", "reasonId"),
    decider: one("user", "decidedBy"),
  },
  phaseSession: {
    applicationPhase: one("applicationPhase", "applicationPhaseId"),
    interviewers: many("sessionInterviewer", "sessionId"),
    feedbacks: many("sessionFeedback", "sessionId"),
    questions: many("sessionPreparationItem", "sessionId"),
    exerciseAttempt: reverseOne("exerciseAttempt", "phaseSessionId"),
  },
  sessionInterviewer: {
    session: one("phaseSession", "sessionId"),
    user: one("user", "userId"),
  },
  sessionPreparationItem: {},
  sessionFeedback: {
    session: one("phaseSession", "sessionId"),
    interviewer: one("user", "interviewerId"),
    items: many("sessionFeedbackItem", "feedbackId"),
  },
  sessionFeedbackItem: {},
  exerciseAttempt: {
    phaseSession: one("phaseSession", "phaseSessionId"),
    candidate: one("candidate", "candidateId"),
    exercise: one("exercise", "exerciseId"),
    evaluation: reverseOne("evaluation", "exerciseAttemptId"),
  },
  positionTransfer: {},
  adminCorrection: {},
};

/** Rows a delete removes with its parent: the `onDelete: Cascade` relations of prisma/schema.prisma among the models above */
const CASCADES: Record<string, Array<[model: string, foreign: string]>> = {
  candidate: [["application", "candidateId"], ["exerciseAttempt", "candidateId"], ["evaluation", "candidateId"]],
  position: [["positionPhase", "positionId"], ["application", "positionId"], ["exercise", "positionId"]],
  positionPhase: [["applicationPhase", "positionPhaseId"], ["phasePreparation", "positionPhaseId"], ["exercise", "positionPhaseId"]],
  phasePreparation: [["phasePreparationItem", "preparationId"], ["phasePreparationInterviewer", "preparationId"]],
  exercise: [["exerciseAttempt", "exerciseId"], ["exerciseQuestion", "exerciseId"]],
  question: [["exerciseQuestion", "questionId"]],
  application: [["applicationPhase", "applicationId"]],
  applicationPhase: [["phaseSession", "applicationPhaseId"]],
  phaseSession: [["sessionInterviewer", "sessionId"], ["sessionPreparationItem", "sessionId"], ["sessionFeedback", "sessionId"], ["exerciseAttempt", "phaseSessionId"]],
  sessionFeedback: [["sessionFeedbackItem", "feedbackId"]],
  exerciseAttempt: [["evaluation", "exerciseAttemptId"]],
  user: [
    ["account", "userId"],
    ["session", "userId"],
    ["position", "createdBy"],
    ["candidate", "createdBy"],
    ["exercise", "createdBy"],
    ["question", "createdBy"],
    ["evaluation", "createdBy"],
  ],
};

/**
 * Compound unique keys of prisma/schema.prisma that a write must keep, as the
 * database checks them on every statement
 */
const UNIQUE: Record<string, string[][]> = {
  positionPhase: [["positionId", "order"]],
  applicationPhase: [["applicationId", "positionPhaseId"]],
  account: [["providerId", "accountId"]],
  user: [["email"]],
  preset: [["name"]],
  phasePreparationInterviewer: [["preparationId", "userId"]],
};

/** Column defaults a create fills in, as the schema declares them */
const DEFAULTS: Record<string, () => Row> = {
  user: () => ({ banned: false, emailVerified: false }),
  applicationPhase: () => ({ status: "pending", outcome: null, reasonId: null, note: null, decidedBy: null, decidedAt: null, enteredAt: new Date() }),
  phaseSession: () => ({ status: "scheduled", sequence: 0, startedAt: null, endedAt: null, meetingUrl: null, createdAt: new Date() }),
  sessionFeedback: () => ({ status: "draft", notes: null, opinion: null, exerciseOutcome: null, exerciseScores: null, exerciseScore: null, practicalInfo: null, submittedAt: null, createdAt: new Date() }),
  sessionFeedbackItem: () => ({ checked: false, note: null }),
  application: () => ({ stage: "triage", decision: null, createdAt: new Date(), stageChangedAt: new Date() }),
  positionTransfer: () => ({ createdAt: new Date() }),
  adminCorrection: () => ({ createdAt: new Date(), positionId: null, applicationId: null, undoOfId: null, seenAt: null }),
};

/** Models with an `@updatedAt` column: every write stamps it, as Prisma does */
const UPDATED_AT = new Set(["user", "account", "phaseSession", "sessionFeedback", "question", "evaluation", "preset", "referenceData", "reason", "phasePreparation"]);

const isPlainObject = (value: unknown): value is Row =>
  typeof value === "object" && value !== null && !(value instanceof Date) && !Array.isArray(value);

/**
 * A deep copy of a stored value. A history copies every table at each step,
 * so plain rows, lists and dates are copied by hand, which is far quicker
 * than `structuredClone`; anything else still goes through it.
 */
function copyOf<T>(value: T): T;
function copyOf(value: unknown): unknown {
  if (typeof value === "function" || typeof value === "symbol") return structuredClone(value);
  if (typeof value !== "object" || value === null) return value;
  if (Array.isArray(value)) return value.map((item) => copyOf(item));
  if (value instanceof Date) return new Date(value.getTime());
  if (Object.getPrototypeOf(value) !== Object.prototype) return structuredClone(value);
  const copy: Row = {};
  for (const key in value) copy[key] = copyOf((value as Row)[key]);
  return copy;
}

const same = (a: unknown, b: unknown) =>
  a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b;

const compare = (a: unknown, b: unknown) => {
  const x = a instanceof Date ? a.getTime() : a;
  const y = b instanceof Date ? b.getTime() : b;
  if (x === y) return 0;
  if (x === null || x === undefined) return -1;
  if (y === null || y === undefined) return 1;
  return (x as number) < (y as number) ? -1 : 1;
};

/** Another column of the same row, as `client.model.fields.x` names it in a filter */
class FieldRef {
  constructor(readonly name: string) {}
}

export type MemoryPrisma = {
  /** The tables as delegates: `client.position.findMany({ where })` */
  client: Record<string, unknown>;
  /** The app's `db` over the tables */
  db: Database;
  tables: Tables;
  /** Replaces every table; the client keeps answering from the new rows */
  load: (tables: Tables) => void;
  snapshot: () => Tables;
  /**
   * Every read the app's code (a file under lib/ or app/) made since
   * `trackReads`, sorted: `file#function: model.method`, and
   * `… > relation` for a relation it reads, each marked `whole` when it
   * fetched every column (no `select`) at least once — a write counts when
   * the code reads the whole row it returned — and `unbounded` when
   * it read a whole table at least once (a `where` that filters nothing,
   * and no `take`), and a relation read `everyRelated` when it fetched
   * every related row (the same, inside the relation). Reads by the test
   * itself are left out. It throws when reads are not tracked, so a law on
   * them never judges an empty list.
   */
  reads: () => Array<{ read: string; whole: boolean; unbounded: boolean; everyRelated: boolean }>;
  /**
   * Forgets the reads and notes the next ones, until `untrackReads`. Off by
   * default: the caller of each query comes from a stack trace, which takes
   * most of the time of a history.
   */
  trackReads: () => void;
  untrackReads: () => void;
};

export function createMemoryPrisma(): MemoryPrisma {
  let tables: Tables = {};
  let nextId = 1;
  let stamps = 0;
  let tracking = false;
  const reads = new Map<string, { whole: boolean; unbounded: boolean; everyRelated: boolean }>();
  const note = (read: string, whole: boolean, unbounded = false, everyRelated = false) => {
    const seen = reads.get(read);
    reads.set(read, {
      whole: (seen?.whole ?? false) || whole,
      unbounded: (seen?.unbounded ?? false) || unbounded,
      everyRelated: (seen?.everyRelated ?? false) || everyRelated,
    });
  };
  /** A distinct `updatedAt` for every write, the same in every run of a history */
  const stamp = () => new Date(Date.UTC(2030, 0, 1) + ++stamps);

  const rows = (model: string) => {
    if (!(model in RELATIONS)) throw new Error(`memory-prisma: unknown model ${model}`);
    tables[model] ??= [];
    return tables[model]!;
  };

  const relationOf = (model: string, name: string) => RELATIONS[model]?.[name];

  /** Deletes the rows and, as the database does, the rows that cascade from them */
  function remove(model: string, list: Row[]) {
    if (list.length === 0) return;
    tables[model] = rows(model).filter((r) => !list.includes(r));
    for (const [child, foreign] of CASCADES[model] ?? []) {
      remove(child, rows(child).filter((r) => list.some((parent) => same(r[foreign], parent.id))));
    }
  }

  const related = (row: Row, relation: Relation): Row[] =>
    rows(relation.model).filter((other) => same(other[relation.foreign], row[relation.local]));

  function matchScalar(row: Row, key: string, filter: unknown): boolean {
    const value = row[key];
    if (!isPlainObject(filter)) return same(value, filter);
    return Object.entries(filter).every(([op, given]) => {
      const arg = given instanceof FieldRef ? row[given.name] : given;
      // As in SQL, null is neither before nor after anything
      const ordered = value != null && arg != null;
      switch (op) {
        case "equals": return same(value, arg);
        case "in": return (arg as unknown[]).some((a) => same(value, a));
        case "notIn": return !(arg as unknown[]).some((a) => same(value, a));
        case "not": return !matchScalar(row, key, arg);
        case "gt": return ordered && compare(value, arg) > 0;
        case "gte": return ordered && compare(value, arg) >= 0;
        case "lt": return ordered && compare(value, arg) < 0;
        case "lte": return ordered && compare(value, arg) <= 0;
        default: throw new Error(`memory-prisma: unknown filter ${op}`);
      }
    });
  }

  function matches(model: string, row: Row, where: Row | undefined): boolean {
    if (!where) return true;
    return Object.entries(where).every(([key, filter]) => {
      if (filter === undefined) return true;
      if (key === "AND") return (filter as Row[]).every((w) => matches(model, row, w));
      if (key === "OR") return (filter as Row[]).some((w) => matches(model, row, w));
      if (key === "NOT") return !matches(model, row, filter as Row);
      const relation = relationOf(model, key);
      if (relation) {
        const targets = related(row, relation);
        if (relation.kind === "one") {
          if (filter === null) return targets.length === 0;
          const f = filter as Row;
          if ("is" in f) return f.is === null ? targets.length === 0 : targets.some((t) => matches(relation.model, t, f.is as Row));
          if ("isNot" in f) return f.isNot === null ? targets.length > 0 : !targets.some((t) => matches(relation.model, t, f.isNot as Row));
          return targets.some((t) => matches(relation.model, t, f));
        }
        const f = filter as Row;
        const ops = Object.keys(f);
        if (ops.length === 0 || ops.some((op) => !["some", "none", "every"].includes(op))) {
          throw new Error(`memory-prisma: to-many filter on ${model}.${key} needs some/none/every`);
        }
        return (
          (!("some" in f) || targets.some((t) => matches(relation.model, t, f.some as Row))) &&
          (!("none" in f) || !targets.some((t) => matches(relation.model, t, f.none as Row))) &&
          (!("every" in f) || targets.every((t) => matches(relation.model, t, f.every as Row)))
        );
      }
      // Compound unique key: { a_b: { a, b } }
      if (key.includes("_") && isPlainObject(filter) && !(key in row)) {
        return Object.entries(filter).every(([field, value]) => same(row[field], value));
      }
      return matchScalar(row, key, filter);
    });
  }

  function sortRows(model: string, list: Row[], orderBy: unknown): Row[] {
    if (!orderBy) return list;
    const keys = Array.isArray(orderBy) ? orderBy : [orderBy];
    const valueOf = (row: Row, spec: Row): [unknown, string] => {
      const [field, dir] = Object.entries(spec)[0]!;
      if (isPlainObject(dir)) {
        const relation = relationOf(model, field);
        if (!relation || relation.kind !== "one") throw new Error(`memory-prisma: orderBy on ${model}.${field}`);
        const target = related(row, relation)[0];
        const [inner, innerDir] = Object.entries(dir)[0]!;
        return [target?.[inner], innerDir as string];
      }
      return [row[field], dir as string];
    };
    return [...list].sort((a, b) => {
      for (const spec of keys as Row[]) {
        const [x, dir] = valueOf(a, spec);
        const [y] = valueOf(b, spec);
        const c = compare(x, y);
        if (c !== 0) return dir === "desc" ? -c : c;
      }
      return 0;
    });
  }

  /** `read` names the read being answered, so its columns are noted; a write's returned row has none */
  function project(model: string, row: Row, select: Row | undefined, include?: Row, read?: string): Row {
    if (read) note(read, !select);
    checkSelect(model, select);
    if (!select) {
      const out: Row = { ...row };
      if (include) Object.assign(out, project(model, row, include, undefined, read));
      return out;
    }
    const out: Row = {};
    for (const [key, spec] of Object.entries(select)) {
      if (!spec) continue;
      if (key === "_count") {
        const counts: Row = {};
        for (const [name, countSpec] of Object.entries((spec as Row).select as Row)) {
          if (!countSpec) continue;
          const relation = relationOf(model, name);
          if (!relation) throw new Error(`memory-prisma: _count of ${model}.${name}`);
          const where = isPlainObject(countSpec) ? (countSpec.where as Row | undefined) : undefined;
          counts[name] = related(row, relation).filter((t) => matches(relation.model, t, where)).length;
        }
        out._count = counts;
        continue;
      }
      const relation = relationOf(model, key);
      if (relation) {
        const args = spec === true ? {} : (spec as Row);
        let targets = related(row, relation).filter((t) => matches(relation.model, t, args.where as Row | undefined));
        if (relation.kind === "one") {
          out[key] = targets[0] ? project(relation.model, targets[0], args.select as Row | undefined, args.include as Row | undefined, read && `${read} > ${key}`) : null;
        } else {
          targets = sortRows(relation.model, targets, args.orderBy);
          if (read) note(`${read} > ${key}`, false, false, typeof args.take !== "number" && !filters(args.where));
          if (typeof args.take === "number") targets = targets.slice(0, args.take);
          out[key] = targets.map((t) => project(relation.model, t, args.select as Row | undefined, args.include as Row | undefined, read && `${read} > ${key}`));
        }
        continue;
      }
      out[key] = row[key];
    }
    return out;
  }

  function find(model: string, args: Row = {}): Row[] {
    let list = rows(model).filter((row) => matches(model, row, args.where as Row | undefined));
    list = sortRows(model, list, args.orderBy);
    if (args.distinct) {
      const seen = new Set<string>();
      list = list.filter((row) => {
        const key = JSON.stringify((args.distinct as string[]).map((f) => row[f]));
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }
    if (typeof args.skip === "number") list = list.slice(args.skip);
    if (typeof args.take === "number") list = list.slice(0, args.take);
    return list;
  }

  /** Throws as the database does (23505) when the row repeats a unique key of another row */
  function assertUnique(model: string, row: Row) {
    for (const keys of UNIQUE[model] ?? []) {
      if (keys.some((key) => row[key] == null)) continue;
      if (rows(model).some((other) => other !== row && keys.every((key) => same(other[key], row[key])))) {
        throw Object.assign(new Error(`memory-prisma: unique constraint failed on ${model} (${keys.join(", ")})`), {
          sqlState: "23505",
        });
      }
    }
  }

  function insert(model: string, data: Row, parent?: { relation: Relation; row: Row }): Row {
    const row: Row = { id: `${model}-${nextId++}`, ...(DEFAULTS[model]?.() ?? {}), ...(UPDATED_AT.has(model) ? { updatedAt: stamp() } : {}) };
    if (parent) row[parent.relation.foreign] = parent.row[parent.relation.local];
    const nested: Array<[Relation, unknown]> = [];
    for (const [key, value] of Object.entries(data)) {
      const relation = relationOf(model, key);
      if (relation) {
        if (!isPlainObject(value) || !("create" in value)) {
          throw new Error(`memory-prisma: nested write ${model}.${key}`);
        }
        if (relation.kind === "one" && relation.local !== "id") {
          // The row points at the related row: create that first
          row[relation.local] = insert(relation.model, value.create as Row)[relation.foreign];
          continue;
        }
        nested.push([relation, value.create]);
        continue;
      }
      if (value !== undefined) row[key] = value;
    }
    assertUnique(model, row);
    rows(model).push(row);
    for (const [relation, create] of nested) {
      for (const child of Array.isArray(create) ? create : [create]) {
        insert(relation.model, child as Row, { relation, row });
      }
    }
    return row;
  }

  function write(model: string, row: Row, data: Row) {
    if (UPDATED_AT.has(model)) row.updatedAt = stamp();
    for (const [key, value] of Object.entries(data)) {
      if (value === undefined) continue;
      if (isPlainObject(value) && "increment" in value) {
        row[key] = (row[key] as number) + (value.increment as number);
      } else if (isPlainObject(value) && "set" in value) {
        row[key] = value.set;
      } else {
        row[key] = value;
      }
    }
    assertUnique(model, row);
  }

  /** The app's function that called the client, as `lib/x.ts#name`, from the stack; none while reads are not tracked */
  function callerOf(): string | undefined {
    if (!tracking) return undefined;
    for (const line of new Error().stack?.split("\n") ?? []) {
      const frame = /at (?:async )?(?:[\w$]+\.)*([\w$]+) \(.*?\/((?:lib|app)\/[^:)]+)/.exec(line);
      if (frame) return `${frame[2]}#${frame[1]}`;
    }
    return undefined;
  }

  /** Whether a where leaves out any row: absent, `{}`, undefined values and empty scalar filters (`id: {}`) leave out none */
  function filters(where: unknown): boolean {
    if (!isPlainObject(where)) return false;
    return Object.entries(where).some(([key, filter]) => {
      if (filter === undefined) return false;
      if (key === "AND" || key === "OR") return (Array.isArray(filter) ? filter : [filter]).some(filters);
      if (key === "NOT") return true;
      return !isPlainObject(filter) || Object.values(filter).some((v) => v !== undefined);
    });
  }

  /** Prisma refuses a select that picks nothing: `{}`, or only false values */
  function checkSelect(model: string, select: Row | undefined) {
    if (select && !Object.values(select).some(Boolean)) {
      throw new Error(`memory-prisma: the select of ${model} needs at least one truthy value`);
    }
  }

  /**
   * The row a write returns (`create`, `update`, `upsert`, `delete`): noted
   * as a read of every column only when the app's code reads a property of it
   * and the write had no `select`, since a write's row comes back whether or
   * not anyone uses it.
   */
  function returned(model: string, method: string, args: Row, row: Row): Row {
    const caller = callerOf();
    if (!caller) return row;
    const read = `${caller}: ${model}.${method}`;
    note(read, false);
    if (args.select) return row;
    return new Proxy(row, {
      get(target, key, receiver) {
        if (typeof key === "string" && key !== "then") note(read, true);
        return Reflect.get(target, key, receiver) as unknown;
      },
    });
  }

  /** A read: its columns are noted even when it finds no row; the test's own reads are not */
  function readRows(model: string, method: string, args: Row): Row[] {
    const caller = callerOf();
    const read = caller && `${caller}: ${model}.${method}`;
    if (read) note(read, !args.select, typeof args.take !== "number" && !filters(args.where));
    checkSelect(model, args.select as Row | undefined);
    return find(model, args).map((row) => project(model, row, args.select as Row | undefined, args.include as Row | undefined, read));
  }

  function delegate(model: string) {
    return {
      fields: new Proxy({}, { get: (_target, name: string) => new FieldRef(name) }),
      findUnique: async (args: Row) => readRows(model, "findUnique", args)[0] ?? null,
      findFirst: async (args: Row = {}) => readRows(model, "findFirst", args)[0] ?? null,
      findMany: async (args: Row = {}) => readRows(model, "findMany", args),
      count: async (args: Row = {}) => find(model, args).length,
      create: async (args: Row) => {
        const row = insert(model, args.data as Row);
        return returned(model, "create", args, project(model, row, args.select as Row | undefined, args.include as Row | undefined));
      },
      update: async (args: Row) => {
        const row = find(model, { where: args.where })[0];
        if (!row) throw new NoRowError(`memory-prisma: ${model}.update found no row`);
        write(model, row, args.data as Row);
        return returned(model, "update", args, project(model, row, args.select as Row | undefined, args.include as Row | undefined));
      },
      upsert: async (args: Row) => {
        const found = find(model, { where: args.where })[0];
        const row = found ?? insert(model, args.create as Row);
        if (found) write(model, found, args.update as Row);
        return returned(model, "upsert", args, project(model, row, args.select as Row | undefined, args.include as Row | undefined));
      },
      createMany: async (args: Row) => {
        const list = args.data as Row[];
        for (const data of list) insert(model, data);
        return { count: list.length };
      },
      updateMany: async (args: Row) => {
        const list = find(model, { where: args.where });
        for (const row of list) write(model, row, args.data as Row);
        return { count: list.length };
      },
      delete: async (args: Row) => {
        const row = find(model, { where: args.where })[0];
        if (!row) throw new NoRowError(`memory-prisma: ${model}.delete found no row`);
        remove(model, [row]);
        return returned(model, "delete", args, project(model, row, args.select as Row | undefined));
      },
      deleteMany: async (args: Row = {}) => {
        const list = find(model, { where: args.where });
        remove(model, list);
        return { count: list.length };
      },
    };
  }

  const snapshot = (): Tables => copyOf(tables);

  const client: Record<string, unknown> = new Proxy(
    {},
    {
      get(_target, prop: string) {
        if (prop === "then") return undefined;
        if (prop === "$transaction") {
          return async (callback: unknown) => {
            if (Array.isArray(callback)) return Promise.all(callback);
            if (typeof callback !== "function") throw new Error("memory-prisma: $transaction takes a callback or an array");
            const saved = snapshot();
            try {
              return await callback(client);
            } catch (error) {
              tables = saved;
              throw error;
            }
          };
        }
        return delegate(prop);
      },
    },
  );

  return {
    client,
    db: databaseOver(client),
    get tables() {
      return tables;
    },
    load: (next) => {
      tables = copyOf(next);
      stamps = 0;
      // Ids continue from the rows loaded, so a replayed history gets the same ids
      nextId =
        1 +
        Math.max(
          0,
          ...Object.values(tables).flatMap((list) =>
            list.map((row) => Number(/-(\d+)$/.exec(String(row.id))?.[1] ?? 0)),
          ),
        );
    },
    snapshot,
    trackReads: () => {
      reads.clear();
      tracking = true;
    },
    untrackReads: () => {
      tracking = false;
    },
    reads: () => {
      if (!tracking) throw new Error("memory-prisma: reads are not tracked, call trackReads first");
      return [...reads].map(([read, seen]) => ({ read, ...seen })).sort((a, b) => a.read.localeCompare(b.read));
    },
  };
}

/** One shared instance: a test mocks "@/lib/db" with its `db` and loads rows into it */
export const memoryPrisma = createMemoryPrisma();
