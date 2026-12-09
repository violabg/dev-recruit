/**
 * This oracle owns how a list turns a request into a page: the page number
 * and page size read from a URL (`parsePageParam`, `parsePageSizeParam`) and
 * the Prisma `skip`/`take` every paginated read builds from them
 * (`toPaging`). It owns `lib/data/pagination.ts#parsePageParam`,
 * `#parsePageSizeParam` and `#toPaging`.
 *
 * ```ts
 * parsePageParam("3")         // → 3
 * parsePageParam("1e400")     // → 1, not Infinity
 * parsePageSizeParam("1e6")   // → 100, the largest page
 * toPaging(Infinity, 20)      // → { page: 1, pageSize: 20, skip: 0, take: 20 }
 * ```
 *
 * Why does a URL value need more than `Number()`? Every list page reads
 * `?page=` (and the candidates and exercises pages `?pageSize=`) from a URL
 * anyone can edit. `Number("1e400")` is Infinity and `Number("1e20")` is a
 * whole number Prisma cannot hold: `skip: Infinity` or `skip: 2e21` makes
 * Prisma throw a validation error and the page fails instead of showing a
 * list.
 *
 * The laws. URL values: a page read from a URL is the whole number at or
 * below the number the text reads as (`Number()`), when that is a positive
 * safe integer, else 1; a page size is read the same way, else
 * DEFAULT_PAGE_SIZE, and is at most MAX_PAGE_SIZE (100). Prisma range: for
 * any page and page size given to toPaging (any value at all), page is a
 * positive safe integer (else 1), pageSize a positive safe integer at most
 * MAX_PAGE_SIZE (else DEFAULT_PAGE_SIZE), take = pageSize and skip =
 * (page − 1) × pageSize, a whole number from 0 to 2^63 − 1 (Prisma's 64-bit
 * range). Decision by Paolo Bernardini (GitHub violabg), 2026-12-09: a page
 * size from a URL is capped at 100, the limit `commonSchemas.pagination`
 * uses; a page past the end of a database list stays an empty page.
 *
 * How the oracle knows. The model reads each value with `Number()` and
 * `Math.floor`, as the law says, and checks the range with BigInt, so a skip
 * past 2^53 is judged exactly. Prisma's limits come from probing the real
 * client: `skip: Infinity` is "Argument `skip` is missing", `skip: 2e19` is
 * "Unable to fit value … into a 64-bit signed integer".
 *
 * Limits: the oracle judges the values these functions return, not the
 * query each data function sends; which list pages call them is checked by
 * reading the code. A page past the end is not judged.
 */
import { oracleProperty, differs, pass, violation } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import fc from "fast-check";
import { describe } from "vitest";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { parsePageParam, parsePageSizeParam, toPaging } from "@/lib/data/pagination";

const MAX = 100;
const INT64_MAX = BigInt(2) ** BigInt(63) - BigInt(1);

const AUTHORITY =
  "Prisma's query validation (probed: skip Infinity → 'Argument skip is missing', skip 2e19 → 'Unable to fit value into a 64-bit signed integer'); the comments of parsePageParam and toPaging (lib/data/pagination.ts). Decision by Paolo Bernardini (GitHub violabg), 2026-12-09: a page size is at most 100, as commonSchemas.pagination; invalid values fall back to the defaults";

// ---------------------------------------------------------------- histories

const SPECIAL_TEXT = ["1e400", "Infinity", "-Infinity", "1e20", "9007199254740993", "9007199254740991", "-0", "2.9", "0.5", "0x10", " 3 ", "", "abc", "100", "101", "1000000", "NaN"];
const SPECIAL_NUMBER = [Infinity, -Infinity, Number.NaN, 2 ** 53 - 1, 2 ** 53, 1e20, -0, 0.5, 1.5, 100, 101, 1e6];

type History = {
  /** 0 integer text, 1 decimal text, 2 special text, 3 any text, 4 missing, 5 an array of two texts */
  textKind: number;
  int: number;
  dbl: number;
  special: number;
  text: string;
  /** 0 integer, 1 double, 2 special number, 3 a string, 4 undefined */
  pageKind: number;
  pageInt: number;
  pageDbl: number;
  pageSpecial: number;
  sizeKind: number;
  sizeInt: number;
  sizeDbl: number;
  sizeSpecial: number;
};

const historyArbitrary = fc.record({
  textKind: fc.integer({ min: 0, max: 5 }),
  int: fc.integer(),
  dbl: fc.double(),
  special: fc.integer({ min: 0, max: SPECIAL_TEXT.length - 1 }),
  text: fc.string({ maxLength: 12 }),
  pageKind: fc.integer({ min: 0, max: 4 }),
  pageInt: fc.integer(),
  pageDbl: fc.double(),
  pageSpecial: fc.integer({ min: 0, max: SPECIAL_NUMBER.length - 1 }),
  sizeKind: fc.integer({ min: 0, max: 4 }),
  sizeInt: fc.integer({ min: -5, max: 300 }),
  sizeDbl: fc.double(),
  sizeSpecial: fc.integer({ min: 0, max: SPECIAL_NUMBER.length - 1 }),
});

type Plan = { history: History; raw: string | string[] | undefined; page: unknown; size: unknown };

function numberOf(kind: number, int: number, dbl: number, special: number): unknown {
  return [int, dbl, SPECIAL_NUMBER[special], String(int), undefined][kind];
}

function resolve(history: History): Plan {
  const texts = [String(history.int), String(history.dbl), SPECIAL_TEXT[history.special]!, history.text];
  const raw =
    history.textKind === 4 ? undefined : history.textKind === 5 ? [SPECIAL_TEXT[history.special]!, String(history.int)] : texts[history.textKind];
  return {
    history,
    raw,
    page: numberOf(history.pageKind, history.pageInt, history.pageDbl, history.pageSpecial),
    size: numberOf(history.sizeKind, history.sizeInt, history.sizeDbl, history.sizeSpecial),
  };
}

const base: History = { textKind: 0, int: 3, dbl: 0, special: 0, text: "", pageKind: 0, pageInt: 1, pageDbl: 0, pageSpecial: 0, sizeKind: 0, sizeInt: 20, sizeDbl: 0, sizeSpecial: 0 };
const special = (text: string) => SPECIAL_TEXT.indexOf(text);
const specialNumber = (value: number) => SPECIAL_NUMBER.findIndex((n) => Object.is(n, value));

const constructed = [
  { name: "page text 1e400", enters: ["text past the largest number"], build: (): History => ({ ...base, textKind: 2, special: special("1e400") }) },
  { name: "page text Infinity", enters: ["text past the largest number"], build: (): History => ({ ...base, textKind: 2, special: special("Infinity") }) },
  { name: "page text 1e20", enters: ["text past the safe integers"], build: (): History => ({ ...base, textKind: 2, special: special("1e20") }) },
  { name: "page text 2^53 + 1", enters: ["text past the safe integers"], build: (): History => ({ ...base, textKind: 2, special: special("9007199254740993") }) },
  { name: "page text 2.9 and hex", enters: ["decimal or hex text"], build: (): History => ({ ...base, textKind: 5, special: special("2.9"), int: 16 }) },
  { name: "page size 1000000", enters: ["text over the largest page size"], build: (): History => ({ ...base, textKind: 2, special: special("1000000") }) },
  { name: "page size 101", enters: ["text over the largest page size"], build: (): History => ({ ...base, textKind: 2, special: special("101") }) },
  { name: "missing value", enters: ["missing text"], build: (): History => ({ ...base, textKind: 4 }) },
  { name: "toPaging with Infinity", enters: ["page not finite"], build: (): History => ({ ...base, pageKind: 2, pageSpecial: specialNumber(Infinity) }) },
  { name: "toPaging with 1e20", enters: ["page past the safe integers"], build: (): History => ({ ...base, pageKind: 2, pageSpecial: specialNumber(1e20) }) },
  { name: "toPaging with fractions", enters: ["page or size not whole"], build: (): History => ({ ...base, pageKind: 2, pageSpecial: specialNumber(1.5), sizeKind: 2, sizeSpecial: specialNumber(0.5) }) },
  { name: "toPaging at the largest skip", enters: ["largest skip"], build: (): History => ({ ...base, pageKind: 2, pageSpecial: specialNumber(2 ** 53 - 1), sizeKind: 0, sizeInt: 100 }) },
  { name: "toPaging with size 1e6", enters: ["size over the largest page size"], build: (): History => ({ ...base, sizeKind: 2, sizeSpecial: specialNumber(1e6) }) },
];

const STATES = [
  "text past the largest number",
  "text past the safe integers",
  "decimal or hex text",
  "text over the largest page size",
  "missing text",
  "page not finite",
  "page past the safe integers",
  "page or size not whole",
  "largest skip",
  "size over the largest page size",
];

// ---------------------------------------------------------------- model

const firstText = (raw: Plan["raw"]) => (Array.isArray(raw) ? raw[0] : raw);

/** The whole number at or below what the text reads as, when it is a positive safe integer */
function readWhole(text: string | undefined): number | null {
  if (text === undefined) return null;
  const whole = Math.floor(Number(text));
  return Number.isSafeInteger(whole) && whole >= 1 ? whole : null;
}

const positiveWhole = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 1 ? value : null;

type Expected = { page: number; pageSize: number; paging: { page: number; pageSize: number; skip: number; take: number } };

function model(plan: Plan): Expected {
  const text = firstText(plan.raw);
  const page = positiveWhole(plan.page) ?? 1;
  const pageSize = Math.min(positiveWhole(plan.size) ?? DEFAULT_PAGE_SIZE, MAX);
  return {
    page: readWhole(text) ?? 1,
    pageSize: Math.min(readWhole(text) ?? DEFAULT_PAGE_SIZE, MAX),
    paging: { page, pageSize, skip: (page - 1) * pageSize, take: pageSize },
  };
}

function reachedStates(plan: Plan): string[] {
  const text = firstText(plan.raw);
  const n = text === undefined ? NaN : Number(text);
  const states: Array<[string, boolean]> = [
    ["text past the largest number", Math.abs(n) === Infinity],
    ["text past the safe integers", Number.isFinite(n) && Math.floor(n) > Number.MAX_SAFE_INTEGER],
    ["decimal or hex text", text !== undefined && /[.xX]/.test(text) && Number.isFinite(n)],
    ["text over the largest page size", Number.isSafeInteger(Math.floor(n)) && Math.floor(n) > MAX],
    ["missing text", text === undefined || text === ""],
    ["page not finite", typeof plan.page === "number" && !Number.isFinite(plan.page)],
    ["page past the safe integers", typeof plan.page === "number" && Number.isFinite(plan.page) && plan.page > Number.MAX_SAFE_INTEGER],
    ["page or size not whole", [plan.page, plan.size].some((v) => typeof v === "number" && Number.isFinite(v) && !Number.isInteger(v))],
    ["largest skip", plan.page === Number.MAX_SAFE_INTEGER && plan.size === MAX],
    ["size over the largest page size", typeof plan.size === "number" && Number.isSafeInteger(plan.size) && plan.size > MAX],
  ];
  return states.filter(([, on]) => on).map(([name]) => name);
}

// ---------------------------------------------------------------- driver

function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  const run = (checkpoint: string, call: () => unknown) => {
    try {
      observe(checkpoint, call());
    } catch (error) {
      observe(`${checkpoint} error`, String(error));
    }
  };
  run("page", () => parsePageParam(plan.raw));
  run("pageSize", () => parsePageSizeParam(plan.raw));
  run("paging", () => toPaging(plan.page, plan.size));
}

const valueAt = (trace: ReadonlyArray<Observation>, checkpoint: string) => trace.find((o) => o.checkpoint === checkpoint)?.value;

function thrown(trace: ReadonlyArray<Observation>, law: string): Verdict | undefined {
  const error = trace.find((o) => o.checkpoint.endsWith(" error"));
  return error ? violation(error.checkpoint, `threw: ${String(error.value)}`, law) : undefined;
}

/** Numbers as text, so Infinity, NaN and -0 stay visible in a difference */
const shown = (value: unknown) => JSON.stringify(value, (_k, v) => (typeof v === "number" ? String(Object.is(v, -0) ? "-0" : v) : v));

// ---------------------------------------------------------------- checks

const LAW_URL = "URL values";
function checkUrl(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  return (
    thrown(trace, LAW_URL) ??
    differs("page", LAW_URL, shown(valueAt(trace, "page")), shown(expected.page)) ??
    differs("pageSize", LAW_URL, shown(valueAt(trace, "pageSize")), shown(expected.pageSize)) ??
    pass
  );
}

const LAW_RANGE = "Prisma range";
function checkRange(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  const failed = thrown(trace, LAW_RANGE);
  if (failed) return failed;
  const paging = valueAt(trace, "paging") as Expected["paging"] | undefined;
  if (typeof paging !== "object" || paging === null) return violation("paging", `toPaging returned ${shown(paging)}`, LAW_RANGE);
  const whole = (v: unknown) => typeof v === "number" && Number.isInteger(v);
  if (!whole(paging.take) || paging.take < 1 || paging.take > MAX)
    return violation("paging", `take ${shown(paging.take)} is not a whole number from 1 to ${MAX}`, LAW_RANGE);
  if (!whole(paging.skip) || paging.skip < 0 || BigInt(paging.skip) > INT64_MAX)
    return violation("paging", `skip ${shown(paging.skip)} is not a whole number from 0 to 2^63 − 1`, LAW_RANGE);
  return differs("paging", LAW_RANGE, shown(paging), shown(expected.paging)) ?? pass;
}

// ---------------------------------------------------------------- laws

const replaceAt = (trace: ReadonlyArray<Observation>, checkpoint: string, value: unknown) =>
  trace.map((o) => (o.checkpoint === checkpoint ? { ...o, value } : o));

const common = {
  histories: { arbitrary: historyArbitrary, states: STATES, runs: 300, fixedSeeds: [20261209], constructed },
  resolve,
  model: (plan: Plan) => model(plan),
  reached: (plan: Plan) => reachedStates(plan),
  driver,
};

describe("pagination of a list", () => {
  oracleProperty({
    ...common,
    owns: [
      "lib/data/pagination.ts#parsePageParam",
      "lib/data/pagination.ts#parsePageSizeParam",
      "lib/data/pagination.ts#toPaging",
    ],
    id: "pagination/url-values",
    law: {
      statement:
        "For any `?page=` or `?pageSize=` value (a text, a list of texts, or none), the page is the whole number at or below what the first text reads as with Number(), when that is a positive safe integer, else 1; the page size is read the same way, else DEFAULT_PAGE_SIZE, and is at most 100.",
      authority: AUTHORITY,
      limits: "Judges the parsed numbers; which pages call these functions is checked by reading the code.",
    },
    check: checkUrl,
    calibrations: [
      { name: "Infinity kept as the page", law: LAW_URL, history: { constructed: "page text 1e400" }, corrupt: (trace) => replaceAt(trace, "page", Infinity) },
      { name: "page size left uncapped", law: LAW_URL, history: { constructed: "page size 1000000" }, corrupt: (trace) => replaceAt(trace, "pageSize", 1_000_000) },
    ],
  });

  oracleProperty({
    ...common,
    owns: [
      "lib/data/pagination.ts#parsePageParam",
      "lib/data/pagination.ts#parsePageSizeParam",
      "lib/data/pagination.ts#toPaging",
    ],
    id: "pagination/prisma-range",
    law: {
      statement:
        "For any page and page size given to toPaging, page is a positive safe integer (else 1), pageSize a positive safe integer at most 100 (else DEFAULT_PAGE_SIZE), take = pageSize, and skip = (page − 1) × pageSize is a whole number from 0 to 2^63 − 1.",
      authority: AUTHORITY,
      limits: "Judges the skip and take toPaging returns, not the query a data function sends.",
    },
    check: checkRange,
    calibrations: [
      {
        name: "skip Infinity",
        law: LAW_RANGE,
        history: { constructed: "toPaging with Infinity" },
        corrupt: (trace) => replaceAt(trace, "paging", { page: Infinity, pageSize: 10, skip: Infinity, take: 10 }),
      },
      {
        name: "skip past 2^63",
        law: LAW_RANGE,
        history: { constructed: "toPaging with 1e20" },
        corrupt: (trace) => replaceAt(trace, "paging", { page: 1e20, pageSize: 10, skip: 1e21, take: 10 }),
      },
    ],
  });
});
