/**
 * An in-memory stand-in for the Prisma client, for tests that drive the real
 * services through whole histories instead of mocking each call. It answers
 * the query shapes those services use: where (scalars, `in`, `notIn`, `not`,
 * `gt`/`gte`/`lt`/`lte`, compound unique keys, to-one relation filters,
 * `some`/`none`/`every`), select with nested relations, `where`/`orderBy` on
 * to-many selects and `_count`, orderBy on a field or a to-one relation's
 * field, `distinct`, nested `create` (to-many and to-one), `{ increment }`, and `$transaction`,
 * which rolls back when its callback throws. A delete cascades as the
 * schema's `onDelete: Cascade` relations do.
 *
 * Only the models and relations declared in RELATIONS exist; a relation it
 * does not know is an error, never a silent empty answer.
 */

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
  user: {},
  candidate: {},
  evaluation: {},
  reason: {},
  position: {
    owner: one("user", "ownerId"),
    phases: many("positionPhase", "positionId"),
    applications: many("application", "positionId"),
  },
  positionPhase: {
    position: one("position", "positionId"),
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
  question: {},
  application: {
    candidate: one("candidate", "candidateId"),
    position: one("position", "positionId"),
    phases: many("applicationPhase", "applicationId"),
  },
  applicationPhase: {
    application: one("application", "applicationId"),
    positionPhase: one("positionPhase", "positionPhaseId"),
    sessions: many("phaseSession", "applicationPhaseId"),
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
  exerciseAttempt: {},
};

/** Rows a delete removes with its parent: the `onDelete: Cascade` relations of prisma/schema.prisma among the models above */
const CASCADES: Record<string, Array<[model: string, foreign: string]>> = {
  candidate: [["application", "candidateId"], ["exerciseAttempt", "candidateId"]],
  position: [["positionPhase", "positionId"], ["application", "positionId"], ["exercise", "positionId"]],
  positionPhase: [["applicationPhase", "positionPhaseId"], ["phasePreparation", "positionPhaseId"], ["exercise", "positionPhaseId"]],
  phasePreparation: [["phasePreparationItem", "preparationId"], ["phasePreparationInterviewer", "preparationId"]],
  exercise: [["exerciseAttempt", "exerciseId"]],
  application: [["applicationPhase", "applicationId"]],
  applicationPhase: [["phaseSession", "applicationPhaseId"]],
  phaseSession: [["sessionInterviewer", "sessionId"], ["sessionPreparationItem", "sessionId"], ["sessionFeedback", "sessionId"], ["exerciseAttempt", "phaseSessionId"]],
  sessionFeedback: [["sessionFeedbackItem", "feedbackId"]],
};

/** Column defaults a create fills in, as the schema declares them */
const DEFAULTS: Record<string, () => Row> = {
  applicationPhase: () => ({ status: "pending", outcome: null, reasonId: null, note: null, decidedBy: null, decidedAt: null, enteredAt: new Date() }),
  phaseSession: () => ({ status: "scheduled", sequence: 0, startedAt: null, endedAt: null, meetingUrl: null, createdAt: new Date() }),
  sessionFeedback: () => ({ status: "draft", notes: null, exerciseOutcome: null, practicalInfo: null, submittedAt: null, createdAt: new Date() }),
  sessionFeedbackItem: () => ({ checked: false, note: null }),
  application: () => ({ stage: "triage", decision: null, createdAt: new Date(), stageChangedAt: new Date() }),
};

const isPlainObject = (value: unknown): value is Row =>
  typeof value === "object" && value !== null && !(value instanceof Date) && !Array.isArray(value);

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

export type MemoryPrisma = {
  client: Record<string, unknown>;
  tables: Tables;
  /** Replaces every table; the client keeps answering from the new rows */
  load: (tables: Tables) => void;
  snapshot: () => Tables;
};

export function createMemoryPrisma(): MemoryPrisma {
  let tables: Tables = {};
  let nextId = 1;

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

  function matchScalar(value: unknown, filter: unknown): boolean {
    if (!isPlainObject(filter)) return same(value, filter);
    return Object.entries(filter).every(([op, arg]) => {
      switch (op) {
        case "equals": return same(value, arg);
        case "in": return (arg as unknown[]).some((a) => same(value, a));
        case "notIn": return !(arg as unknown[]).some((a) => same(value, a));
        case "not": return !matchScalar(value, arg);
        case "gt": return compare(value, arg) > 0;
        case "gte": return compare(value, arg) >= 0;
        case "lt": return compare(value, arg) < 0;
        case "lte": return compare(value, arg) <= 0;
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
      return matchScalar(row[key], filter);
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

  function project(model: string, row: Row, select: Row | undefined, include?: Row): Row {
    if (!select) {
      const out: Row = { ...row };
      if (include) Object.assign(out, project(model, row, include));
      return out;
    }
    const out: Row = {};
    for (const [key, spec] of Object.entries(select)) {
      if (!spec) continue;
      if (key === "_count") {
        const counts: Row = {};
        for (const [name, countSpec] of Object.entries((spec as Row).select as Row)) {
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
          out[key] = targets[0] ? project(relation.model, targets[0], args.select as Row | undefined, args.include as Row | undefined) : null;
        } else {
          targets = sortRows(relation.model, targets, args.orderBy);
          if (typeof args.take === "number") targets = targets.slice(0, args.take);
          out[key] = targets.map((t) => project(relation.model, t, args.select as Row | undefined, args.include as Row | undefined));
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

  function insert(model: string, data: Row, parent?: { relation: Relation; row: Row }): Row {
    const row: Row = { id: `${model}-${nextId++}`, ...(DEFAULTS[model]?.() ?? {}) };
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
    rows(model).push(row);
    for (const [relation, create] of nested) {
      for (const child of Array.isArray(create) ? create : [create]) {
        insert(relation.model, child as Row, { relation, row });
      }
    }
    return row;
  }

  function write(row: Row, data: Row) {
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
  }

  function delegate(model: string) {
    return {
      findUnique: async (args: Row) => {
        const found = find(model, args)[0];
        return found ? project(model, found, args.select as Row | undefined, args.include as Row | undefined) : null;
      },
      findFirst: async (args: Row = {}) => {
        const found = find(model, args)[0];
        return found ? project(model, found, args.select as Row | undefined, args.include as Row | undefined) : null;
      },
      findMany: async (args: Row = {}) =>
        find(model, args).map((row) => project(model, row, args.select as Row | undefined, args.include as Row | undefined)),
      count: async (args: Row = {}) => find(model, args).length,
      create: async (args: Row) => {
        const row = insert(model, args.data as Row);
        return project(model, row, args.select as Row | undefined, args.include as Row | undefined);
      },
      update: async (args: Row) => {
        const row = find(model, { where: args.where })[0];
        if (!row) throw new Error(`memory-prisma: ${model}.update found no row`);
        write(row, args.data as Row);
        return project(model, row, args.select as Row | undefined, args.include as Row | undefined);
      },
      updateMany: async (args: Row) => {
        const list = find(model, { where: args.where });
        for (const row of list) write(row, args.data as Row);
        return { count: list.length };
      },
      delete: async (args: Row) => {
        const row = find(model, { where: args.where })[0];
        if (!row) throw new Error(`memory-prisma: ${model}.delete found no row`);
        remove(model, [row]);
        return row;
      },
      deleteMany: async (args: Row = {}) => {
        const list = find(model, { where: args.where });
        remove(model, list);
        return { count: list.length };
      },
    };
  }

  const snapshot = (): Tables => structuredClone(tables);

  const client: Record<string, unknown> = new Proxy(
    {},
    {
      get(_target, prop: string) {
        if (prop === "then") return undefined;
        if (prop === "$transaction") {
          return async (callback: unknown) => {
            if (typeof callback !== "function") throw new Error("memory-prisma: only interactive transactions");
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
    get tables() {
      return tables;
    },
    load: (next) => {
      tables = structuredClone(next);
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
  };
}

/** One shared instance: a test mocks "@/lib/prisma" with its client and loads rows into it */
export const memoryPrisma = createMemoryPrisma();
