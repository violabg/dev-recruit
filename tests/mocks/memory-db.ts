/**
 * The query API of `lib/db.ts` over plain delegates, for tests: the in-memory
 * tables of memory-prisma.ts, or a test's own `vi.fn()`s. A chain such as
 * `db.orm.public.Position.where({ id }).select("title").first()` becomes one
 * call of a delegate, `position.findUnique({ where: { id }, select: { title: true } })`,
 * so a test reads and asserts one plain object for each query.
 *
 * Each terminal calls one method, always synchronously (the in-memory tables
 * read the caller from the stack): `all` calls `findMany`; `first` calls
 * `findUnique` when the filter gives values only, among them a unique key,
 * and `findFirst` otherwise;
 * `updateFirst`, `updateAndCount`, `deleteFirst`, `deleteAndCount`,
 * `createAndCount` and a `count()` aggregate call `update`, `updateMany`,
 * `delete`, `deleteMany`, `createMany` and `count`. A relation included as
 * `count()` is asked as `_count` and answered under the relation's own name.
 *
 * As the real client does, a filter on `undefined` is refused, and
 * `updateFirst` and `deleteFirst` answer null when no row matches. Anything
 * outside the parts of the API the app uses is an error, never a silent
 * empty answer. Models, relations and unique keys come from the generated
 * contract.
 */
import contract from "@/lib/prisma/contract.json";
import type { Database, DbTransaction } from "@/lib/db";

type Args = Record<string, unknown>;
type Method = (args?: Args) => unknown;
/** What answers the queries: `delegates.position.findMany(args)` */
export type Delegates = Record<string, unknown>;

/** A delegate throws it when an update or a delete finds no row */
export class NoRowError extends Error {}

// ====================
// CONTRACT
// ====================

type ContractModel = {
  relations?: Record<string, { cardinality: string; to: { model: string } }>;
  storage: { table: string; fields: Record<string, { column: string }> };
};
type ContractTable = {
  primaryKey?: { columns: string[] };
  uniques: Array<{ columns: string[] }>;
  indexes: Array<{ columns: string[]; unique?: boolean }>;
};
const MODELS = contract.domain.namespaces.public.models as unknown as Record<string, ContractModel>;
const TABLES = contract.storage.namespaces.public.entries.table as unknown as Record<string, ContractTable>;

const modelOf = (name: string): ContractModel => {
  const model = MODELS[name];
  if (!model) throw new Error(`memory-db: unknown model ${name}`);
  return model;
};
const relationOf = (model: string, name: string) => modelOf(model).relations?.[name];
const isMany = (model: string, name: string) => relationOf(model, name)!.cardinality.endsWith(":N");

/** The unique keys of a model, as field names */
const uniqueKeys = (model: string): string[][] => {
  const { table, fields } = modelOf(model).storage;
  const fieldOf = new Map(Object.entries(fields).map(([field, { column }]) => [column, field]));
  const { primaryKey, uniques, indexes } = TABLES[table]!;
  return [...(primaryKey ? [primaryKey] : []), ...uniques, ...indexes.filter((i) => i.unique)].map((key) =>
    key.columns.map((column) => fieldOf.get(column)!),
  );
};

// ====================
// CONDITIONS
// ====================

const isObject = (value: unknown): value is Args =>
  typeof value === "object" && value !== null && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;

const given = <T>(value: T, where: string): T => {
  if (value === undefined) throw new Error(`memory-db: ${where} is undefined; put an optional condition inside with()`);
  return value;
};

/** A condition: the plain `where` it stands for */
class Condition {
  constructor(readonly where: Args) {}
}

/** Two filters that hold together, as one object when no key says two things */
function both(a: Args, b: Args): Args | undefined {
  const merged = { ...a };
  for (const [key, value] of Object.entries(b)) {
    if (!(key in merged)) {
      merged[key] = value;
      continue;
    }
    const other = merged[key];
    if (key === "OR" || key === "NOT" || key === "some" || key === "none" || key === "every") return undefined;
    if (key === "AND") {
      merged.AND = [...(other as Args[]), ...(value as Args[])];
      continue;
    }
    const inner = isObject(other) && isObject(value) ? both(other, value) : undefined;
    if (!inner) return undefined;
    merged[key] = inner;
  }
  return merged;
}
const allOf = (wheres: Args[]): Args =>
  wheres.reduce((all, where) => both(all, where) ?? both(all, { AND: [where] })!, {});

const whereOf = (condition: unknown): Args => {
  if (!(condition instanceof Condition)) throw new Error("memory-db: a where callback returned something that is not a condition");
  return condition.where;
};

/** `and`, `or`, `not` and `all` of the client's package: the setup file puts them in place of the real ones */
export const conditions = {
  and: (...list: Condition[]) => new Condition(allOf(list.map(whereOf))),
  or: (...list: Condition[]) => new Condition({ OR: list.map(whereOf) }),
  not: (condition: Condition) => new Condition({ NOT: whereOf(condition) }),
  all: () => new Condition({}),
};

/** The text filter an `ilike` pattern stands for */
function textFilter(pattern: string): Args {
  const parts = pattern.split(/(?<!\\)%/).map((part) => part.replace(/\\([\\%_])/g, "$1"));
  if (parts.length === 1) return { equals: parts[0] };
  if (parts.length === 3 && parts[0] === "" && parts[2] === "") return { contains: parts[1] };
  if (parts.length === 2) {
    return { ...(parts[0] && { startsWith: parts[0] }), ...(parts[1] && { endsWith: parts[1] }) };
  }
  throw new Error(`memory-db: unknown pattern ${pattern}`);
}

/** A column of the row a callback receives; `at` wraps what it says into the relations that lead to it */
class Field {
  constructor(
    readonly delegates: Delegates,
    readonly model: string,
    readonly name: string,
    readonly at: (filter: unknown) => Args,
  ) {}
  private is(op: string, value: unknown) {
    given(value, `${this.model}.${this.name}`);
    const arg = value instanceof Field ? value.reference() : value;
    return new Condition(this.at(op === "equals" && !(value instanceof Field) ? arg : { [op]: arg }));
  }
  /** The same row's column, as the delegate names it in a filter */
  private reference() {
    const delegate = this.delegates[delegateName(this.model)] as { fields?: Args } | undefined;
    return delegate?.fields?.[this.name] ?? { field: this.name };
  }
  eq = (value: unknown) => this.is("equals", value);
  neq = (value: unknown) => this.is("not", value);
  in = (values: unknown) => this.is("in", values);
  notIn = (values: unknown) => this.is("notIn", values);
  gt = (value: unknown) => this.is("gt", value);
  gte = (value: unknown) => this.is("gte", value);
  lt = (value: unknown) => this.is("lt", value);
  lte = (value: unknown) => this.is("lte", value);
  isNull = () => new Condition(this.at(null));
  isNotNull = () => new Condition(this.at({ not: null }));
  like = (pattern: string) => new Condition(this.at(textFilter(pattern)));
  ilike = (pattern: string) => new Condition(this.at({ ...textFilter(pattern), mode: "insensitive" }));
  asc = () => this.at("asc");
  desc = () => this.at("desc");
}

/** The row a callback receives: its columns, and its relations with `some`, `none` and `every` */
const rowOf = (delegates: Delegates, model: string, at: (filter: Args) => Args = (filter) => filter): Args =>
  new Proxy({} as Args, {
    get(_target, name) {
      if (typeof name !== "string") return undefined;
      const relation = relationOf(model, name);
      if (!relation) {
        if (!(name in modelOf(model).storage.fields)) throw new Error(`memory-db: ${model} has no field ${name}`);
        return new Field(delegates, model, name, (filter) => at({ [name]: filter }));
      }
      const matching = (condition: unknown) =>
        condition === undefined ? {} : conditionOf(delegates, relation.to.model, condition);
      if (isMany(model, name)) {
        const filter = (op: string) => (condition?: unknown) => new Condition(at({ [name]: { [op]: matching(condition) } }));
        return { some: filter("some"), none: filter("none"), every: filter("every") };
      }
      const target = rowOf(delegates, relation.to.model, (filter) => at({ [name]: filter }));
      return new Proxy(target, {
        get(_row, key) {
          if (key === "some") return (condition?: unknown) => new Condition(at({ [name]: condition === undefined ? { isNot: null } : matching(condition) }));
          if (key === "none") {
            return (condition?: unknown) =>
              new Condition(at({ [name]: condition === undefined ? null : { isNot: matching(condition) } }));
          }
          return Reflect.get(target, key) as unknown;
        },
      });
    },
  });

/** SQL text with one column in it: only the shapes the app writes */
const fns = {
  raw: (strings: TemplateStringsArray, ...values: unknown[]) => ({
    returns: () => {
      const text = strings.join("?");
      if (text === "? = ANY(?)") return new Condition((values[1] as Field).at({ has: values[0] }));
      if (text === "?::int") return values[0];
      if (text === "? + 1") return { increment: 1 };
      throw new Error(`memory-db: unknown SQL ${text}`);
    },
  }),
};

function conditionOf(delegates: Delegates, model: string, condition: unknown): Args {
  if (typeof condition === "function") {
    return whereOf((condition as (row: Args, tools: unknown) => unknown)(rowOf(delegates, model), { fns }));
  }
  if (condition instanceof Condition) return condition.where;
  for (const [field, value] of Object.entries(condition as Args)) given(value, `${model}.${field}`);
  return condition as Args;
}

// ====================
// WRITES
// ====================

/** The client refuses a nested create without rows */
function refuseEmpty(): never {
  throw new Error("normalizeInsertRows requires at least one row");
}

/** The writes of a relation inside a create or an update */
const relationWrites = (delegates: Delegates, model: string, wheres: Args[] = []): Args => ({
  where: (condition: unknown) => relationWrites(delegates, model, [...wheres, conditionOf(delegates, model, condition)]),
  create: (rows: Args | Args[]) => ({
    create: Array.isArray(rows) && rows.length === 0 ? refuseEmpty() : Array.isArray(rows) ? rows.map((row) => dataOf(delegates, model, row)) : dataOf(delegates, model, rows),
  }),
  updateAll: (data: Args) => ({ updateMany: { where: allOf(wheres), data: dataOf(delegates, model, data) } }),
  deleteAll: () => ({ deleteMany: allOf(wheres) }),
});

/** The plain data of a write: a relation's callback becomes the nested write it describes */
function dataOf(delegates: Delegates, model: string, data: unknown): Args {
  const plain =
    typeof data === "function"
      ? (data as (row: Args, tools: unknown) => Args)(rowOf(delegates, model), { fns })
      : (data as Args);
  return Object.fromEntries(
    Object.entries(plain).map(([key, value]) => {
      if (typeof value !== "function") return [key, value];
      const relation = relationOf(model, key);
      if (!relation) throw new Error(`memory-db: ${model}.${key} is not a relation`);
      return [key, (value as (writes: Args) => unknown)(relationWrites(delegates, relation.to.model))];
    }),
  );
}

// ====================
// QUERIES
// ====================

const delegateName = (model: string) => model[0]!.toLowerCase() + model.slice(1);

type State = {
  wheres: Args[];
  select?: string[];
  include: Record<string, Query | "count">;
  countWheres: Record<string, Args>;
  orderBy?: unknown;
  skip?: number;
  take?: number;
};

const isPresent = (value: unknown) => value !== undefined && value !== null && value !== false && value !== "";

class Query {
  constructor(
    private readonly delegates: Delegates,
    private readonly model: string,
    private readonly state: State = { wheres: [], include: {}, countWheres: {} },
  ) {}

  private but(change: Partial<State>) {
    return new Query(this.delegates, this.model, { ...this.state, ...change });
  }

  where(condition: unknown) {
    return this.but({ wheres: [...this.state.wheres, conditionOf(this.delegates, this.model, condition)] });
  }
  with(fragment: (query: Query) => unknown) {
    const result = fragment(this);
    return isPresent(result) ? (result as Query) : this;
  }
  fragment<T>(body: T): T {
    return body;
  }
  select(...fields: string[]) {
    for (const field of fields) {
      if (!(field in modelOf(this.model).storage.fields)) throw new Error(`memory-db: ${this.model} has no field ${field}`);
    }
    return this.but({ select: fields });
  }
  include(name: string, refine?: (query: Query) => unknown) {
    const relation = relationOf(this.model, name);
    if (!relation) throw new Error(`memory-db: ${this.model} has no relation ${name}`);
    const query = new Query(this.delegates, relation.to.model);
    const refined = refine ? refine(query) : query;
    if (refined instanceof Counted) {
      return this.but({
        include: { ...this.state.include, [name]: "count" },
        countWheres: { ...this.state.countWheres, [name]: refined.where },
      });
    }
    if (!(refined instanceof Query)) throw new Error(`memory-db: unknown include of ${this.model}.${name}`);
    return this.but({ include: { ...this.state.include, [name]: refined } });
  }
  orderBy(order: unknown) {
    const row = rowOf(this.delegates, this.model);
    const one = (key: unknown) => (key as (row: Args, tools: unknown) => unknown)(row, { fns });
    return this.but({ orderBy: Array.isArray(order) ? order.map(one) : one(order) });
  }
  offset(skip: number) {
    return this.but({ skip });
  }
  limit(take: number) {
    return this.but({ take });
  }
  /** Inside an include: how many rows the relation has */
  count() {
    return new Counted(allOf(this.state.wheres));
  }

  /** What the query selects, as `select`, or as `include` when it names no column */
  private shape(): Args {
    const { select, include, countWheres } = this.state;
    const relations: Args = {};
    const counts: Args = {};
    for (const [name, query] of Object.entries(include)) {
      if (query === "count") {
        const where = countWheres[name]!;
        counts[name] = Object.keys(where).length > 0 ? { where } : true;
        continue;
      }
      const args = query.args();
      relations[name] = Object.keys(args).length > 0 ? args : true;
    }
    if (Object.keys(counts).length > 0) relations._count = { select: counts };
    if (select) return { select: { ...Object.fromEntries(select.map((field) => [field, true])), ...relations } };
    return Object.keys(relations).length > 0 ? { include: relations } : {};
  }
  private filter(): Args {
    return this.state.wheres.length > 0 ? { where: allOf(this.state.wheres) } : {};
  }
  private args(): Args {
    const { orderBy, skip, take } = this.state;
    return {
      ...this.filter(),
      ...this.shape(),
      ...(orderBy !== undefined && { orderBy }),
      ...(skip !== undefined && { skip }),
      ...(take !== undefined && { take }),
    };
  }

  /** Moves each asked count from `_count` to its relation's name, down the included rows */
  private counted(row: unknown): unknown {
    if (typeof row !== "object" || row === null) return row;
    const included = Object.entries(this.state.include);
    if (included.length === 0) return row;
    const { _count, ...out } = row as Args & { _count?: Args };
    for (const [name, query] of included) {
      if (query === "count") {
        if (_count && name in _count) out[name] = _count[name];
        continue;
      }
      const value = out[name];
      if (value !== undefined) out[name] = Array.isArray(value) ? value.map((item) => query.counted(item)) : query.counted(value);
    }
    return out;
  }
  private hasCounts(): boolean {
    return Object.values(this.state.include).some((query) => query === "count" || query.hasCounts());
  }
  private answer(result: unknown): unknown {
    if (!this.hasCounts()) return result;
    return Array.isArray(result) ? result.map((row) => this.counted(row)) : this.counted(result);
  }

  private call(method: string, args?: Args): Promise<unknown> {
    const delegate = this.delegates[delegateName(this.model)] as Record<string, Method> | undefined;
    if (typeof delegate?.[method] !== "function") throw new Error(`memory-db: no ${delegateName(this.model)}.${method}`);
    return Promise.resolve(args === undefined ? delegate[method]() : delegate[method](args));
  }
  private async orNull(result: Promise<unknown>): Promise<unknown> {
    try {
      return this.answer(await result);
    } catch (error) {
      if (error instanceof NoRowError) return null;
      throw error;
    }
  }
  private async countOf(result: Promise<unknown>): Promise<number> {
    return ((await result) as { count: number } | undefined)?.count ?? 0;
  }

  all(): Promise<unknown> {
    return this.call("findMany", this.args()).then((rows) => this.answer(rows));
  }
  first(): Promise<unknown> {
    const { where = {} } = this.filter() as { where?: Args };
    const fixed = Object.values(where).every((value) => value !== null && !isObject(value) && !Array.isArray(value));
    const unique = fixed && uniqueKeys(this.model).some((key) => key.every((field) => field in where));
    const [method, other] = unique ? ["findUnique", "findFirst"] : ["findFirst", "findUnique"];
    // A test's own delegates may answer a single row under one name only
    const delegate = this.delegates[delegateName(this.model)] as Args | undefined;
    return this.call(delegate?.[method] || !delegate?.[other] ? method : other, this.args()).then((row) => this.answer(row) ?? null);
  }
  firstOrThrow(): Promise<unknown> {
    return this.first().then((row) => {
      if (row === null) throw new Error(`memory-db: no ${this.model} matches`);
      return row;
    });
  }
  aggregate(spec: (aggregate: { count(): "count" }) => Args): Promise<Args> {
    const [[name, value], ...rest] = Object.entries(spec({ count: () => "count" })) as [[string, unknown], ...unknown[]];
    if (value !== "count" || rest.length > 0) throw new Error("memory-db: only one count() is known");
    return this.call("count", this.filter()).then((total) => ({ [name]: total }));
  }
  groupBy(...by: string[]) {
    return {
      aggregate: async (spec: (aggregate: { count(): "count" }) => Args): Promise<Args[]> => {
        const [name] = Object.keys(spec({ count: () => "count" }));
        const groups = (await this.call("groupBy", { by, ...this.filter(), _count: { _all: true } })) as Array<
          Args & { _count: { _all: number } }
        >;
        return groups.map(({ _count, ...group }) => ({ ...group, [name!]: _count._all }));
      },
    };
  }

  create(data: unknown): Promise<unknown> {
    return this.call("create", { data: dataOf(this.delegates, this.model, data), ...this.shape() }).then((row) => this.answer(row));
  }
  createAndCount(rows: unknown[]): Promise<number> {
    return this.countOf(this.call("createMany", { data: rows.map((row) => dataOf(this.delegates, this.model, row)) }));
  }
  updateFirst(data: unknown): Promise<unknown> {
    return this.orNull(this.call("update", { ...this.filter(), data: dataOf(this.delegates, this.model, data), ...this.shape() }));
  }
  updateAndCount(data: unknown): Promise<number> {
    return this.countOf(this.call("updateMany", { ...this.filter(), data: dataOf(this.delegates, this.model, data) }));
  }
  upsert({ create, update, conflictOn }: { create: Args; update: Args; conflictOn: string[] }): Promise<unknown> {
    const key = Object.fromEntries(conflictOn.map((field) => [field, create[field]]));
    return this.call("upsert", {
      where: conflictOn.length > 1 ? { [conflictOn.join("_")]: key } : key,
      create: dataOf(this.delegates, this.model, create),
      update: dataOf(this.delegates, this.model, update),
      ...this.shape(),
    }).then((row) => this.answer(row));
  }
  deleteFirst(): Promise<unknown> {
    return this.orNull(this.call("delete", { ...this.filter(), ...this.shape() }));
  }
  deleteAndCount(): Promise<number> {
    return this.countOf(this.call("deleteMany", this.filter()));
  }
}

class Counted {
  constructor(readonly where: Args) {}
}

// ====================
// CLIENT
// ====================

const DELEGATES = Symbol("delegates");

/** One client for each set of delegates, so a test can compare the client a function was given */
const clients = new WeakMap<Delegates, Database & DbTransaction>();

/** The app's `db`, or an open transaction of it, over the given delegates */
export function databaseOver(delegates: Delegates): Database & DbTransaction {
  const made = clients.get(delegates);
  if (made) return made;
  const models = new Proxy({}, {
    get: (_target, name) => (typeof name === "string" && name in MODELS ? new Query(delegates, name) : undefined),
  });
  const client = {
    [DELEGATES]: delegates,
    orm: { public: models },
    transaction: (body: (tx: unknown) => unknown) =>
      (delegates.$transaction as (body: (tx: Delegates) => unknown) => unknown)((tx) => body(databaseOver(tx))),
    close: () => Promise.resolve(),
  };
  const db = client as unknown as Database & DbTransaction;
  clients.set(delegates, db);
  return db;
}

/** The delegates a mocked `db` stands on, to say what they answer and see what they were asked */
export const delegatesOf = (db: Database): any => (db as unknown as Record<symbol, Delegates>)[DELEGATES];
