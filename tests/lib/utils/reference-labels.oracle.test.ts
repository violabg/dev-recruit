/**
 * This oracle owns how a new reference label is compared with its list. It
 * owns lib/utils/reference-labels.ts.
 *
 * ```ts
 * classifyLabel("node js", ["React", "Node.js"])   // → duplicate of "Node.js": blocked
 * classifyLabel("Postgres", ["PostgreSQL"])        // → alias of "PostgreSQL": suggested instead
 * classifyLabel("Kotiln", ["Kotlin"])              // → similar to "Kotlin": a warning to confirm
 * classifyLabel("JavaScript", ["Java"])            // → new
 * ```
 *
 * The law, from decision 15 by Paolo Bernardini (GitHub violabg),
 * 2026-12-12 (next-steps/PERMISSIONS_DECISIONS.md): "Reference data …:
 * everyone may add, with duplicate detection (case/punctuation equal →
 * block; known alias → suggest existing; similar → warn and confirm;
 * distinct like Java/JavaScript → allow)." For every new label and list:
 * it is a duplicate of the first label equal to it ignoring letter case,
 * accents, spaces and punctuation ("+" and "#" count: C, C++ and C# differ);
 * otherwise an alias of the first label that is another known name of the
 * same thing; otherwise similar to the closest label (the first among
 * equally close) within one edit (a letter added, removed, changed, or two
 * swapped) for labels of 5 to 8 letters and two edits from 9, never for
 * shorter ones; otherwise new.
 *
 * How the oracle knows. The model writes the comparison key, the known
 * names and the edit distance on its own (the distance as a plain
 * recursion); the driver calls the real function. New labels come from a
 * vocabulary of real names, spellings and near misses, with up to three
 * generated typos.
 *
 * Limits: the known names are the ones listed here; a label is compared
 * only with the list of its own category.
 */
import { oracleProperty, differs, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import fc from "fast-check";
import { describe } from "vitest";

import { classifyLabel } from "@/lib/utils/reference-labels";

const AUTHORITY =
  'Decision 15 by Paolo Bernardini (GitHub violabg), 2026-12-12, next-steps/PERMISSIONS_DECISIONS.md: "everyone may add, with duplicate detection (case/punctuation equal → block; known alias → suggest existing; similar → warn and confirm; distinct like Java/JavaScript → allow)."';

/** Known other names of the same thing, by comparison key */
const KNOWN_NAMES = [
  ["javascript", "js", "ecmascript"],
  ["typescript", "ts"],
  ["cplusplus", "cpp"],
  ["csharp", "cs"],
  ["go", "golang"],
  ["python", "py"],
  ["postgresql", "postgres"],
  ["sqlserver", "mssql", "microsoftsqlserver"],
  ["mongodb", "mongo"],
  ["react", "reactjs"],
  ["vuejs", "vue"],
  ["nodejs", "node"],
  ["nextjs", "next"],
  ["scikitlearn", "sklearn"],
  ["kubernetes", "k8s"],
  ["aws", "amazonwebservices"],
  ["googlecloud", "gcp", "googlecloudplatform"],
  ["azure", "microsoftazure"],
  ["cicd", "continuousintegration"],
  ["lavorodisquadra", "lavoroinsquadra", "teamwork"],
  ["problemsolving", "risoluzionedeiproblemi"],
  ["comunicazione", "communication"],
  ["partitaiva", "piva", "freelance"],
  ["tempoindeterminato", "indeterminato"],
  ["tempodeterminato", "determinato"],
  ["stage", "tirocinio", "internship"],
  ["junior", "jr"],
  ["senior", "sr"],
  ["midlevel", "mid", "middle"],
];

/** Labels as people write them: list entries, other spellings, other names, typos, distinct names */
const LABELS = [
  "JavaScript", "Java", "JS", "javascript ", "Java Script", "Javascrpit",
  "TypeScript", "TS", "C", "C++", "C#", "cpp", "Go", "Golang", "Git",
  "Python", "Py", "Kotlin", "Kotiln", "Rust", "Ruby",
  "PostgreSQL", "Postgres", "PostgresQL", "Postgre", "MySQL", "My SQL", "SQL Server", "MSSQL", "MongoDB", "Mongo",
  "React", "ReactJS", "React Native", "Vue.js", "Vue", "Node.js", "node js", "NodeJS", "Next.js", "Angular", "AngularJS",
  "scikit-learn", "sklearn", "Kubernetes", "K8s", "Kubernets", "Kubrenets", "AWS", "Amazon Web Services", "Azure", "Google Cloud", "GCP", "CI/CD",
  "Lavoro di squadra", "Lavoro in squadra", "Teamwork", "Problem solving", "Problem-Solving", "Comunicazione", "Communication",
  "Creatività", "Creativita", "Adattabilità", "Partita IVA", "P.IVA", "Freelance", "Tempo indeterminato", "Tempo determinato",
  "Stage", "Tirocinio", "Junior", "Jr", "Senior", "Sr", "Mid-Level", "Middle", "Lead", "Leadership",
];

/** A typo made to a label: a letter added, removed, changed, or two swapped, at a position */
type Typo = { op: number; at: number; letter: number };
/** A new label (from the vocabulary, with typos) and the list it joins */
type Case = { label: number; typos: Typo[]; existing: number[] };
type Cases = { cases: Case[] };

const resolve = (plan: Cases) => plan;

const at = (label: string) => LABELS.indexOf(label);
const c = (label: string, ...existing: string[]): Case => ({ label: at(label), typos: [], existing: existing.map(at) });

/** The label the case adds: its vocabulary label with the typos applied */
function labelOf(k: Case): string {
  let s = LABELS[k.label]!;
  for (const { op, at: position, letter } of k.typos) {
    const p = position % (s.length + 1);
    const char = String.fromCharCode(97 + letter);
    if (op === 0) s = s.slice(0, p) + char + s.slice(p);
    else if (s.length === 0) continue;
    else if (op === 1) s = s.slice(0, p % s.length) + s.slice((p % s.length) + 1);
    else if (op === 2) s = s.slice(0, p % s.length) + char + s.slice((p % s.length) + 1);
    else if (s.length > 1) {
      const q = p % (s.length - 1);
      s = s.slice(0, q) + s[q + 1] + s[q] + s.slice(q + 2);
    }
  }
  return s;
}

const constructed = [
  {
    name: "the decision's examples",
    enters: ["duplicate", "alias", "similar", "new", "Java and JavaScript distinct", "C, C++ and C# distinct", "accents ignored", "two edits on a long label"],
    build: (): Cases => ({
      cases: [
        c("node js", "React", "Node.js"),
        c("Postgres", "MySQL", "PostgreSQL"),
        c("Kotiln", "Kotlin"),
        c("JavaScript", "Java"),
        c("C++", "C", "C#"),
        c("Creativita", "Creatività"),
        c("Kubrenets", "Kubernetes"),
      ],
    }),
  },
  {
    name: "closest and first",
    enters: ["duplicate before alias", "closest of two similar", "short labels never similar", "alias across spellings"],
    build: (): Cases => ({
      cases: [c("JS", "JavaScript", "JS"), c("Kubrenets", "Kubernetes", "Kubernets"), c("Jr", "Sr"), c("P.IVA", "Partita IVA"), c("Middle", "Mid-Level")],
    }),
  },
];

const histories = {
  arbitrary: fc.record({
    cases: fc.array(
      fc.record({
        label: fc.nat(LABELS.length - 1),
        typos: fc.array(fc.record({ op: fc.nat(3), at: fc.nat(30), letter: fc.nat(25) }), { maxLength: 3 }),
        existing: fc.uniqueArray(fc.nat(LABELS.length - 1), { maxLength: 6 }),
      }),
      { minLength: 1, maxLength: 12 },
    ),
  }),
  states: [...new Set(constructed.flatMap((k) => k.enters))],
  runs: 150,
  fixedSeeds: [20261213],
  constructed,
};

// ---------------------------------------------------------------- model

const keyOf = (label: string) =>
  label
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\+/g, "plus")
    .replace(/#/g, "sharp")
    .replace(/[^a-z0-9]/g, "");

/** Letters added, removed, changed, or two neighbours swapped */
function edits(a: string, b: string): number {
  const memo = new Map<string, number>();
  const go = (i: number, j: number): number => {
    const k = `${i},${j}`;
    if (memo.has(k)) return memo.get(k)!;
    let best: number;
    if (i === a.length) best = b.length - j;
    else if (j === b.length) best = a.length - i;
    else {
      best = Math.min(go(i + 1, j) + 1, go(i, j + 1) + 1, go(i + 1, j + 1) + (a[i] === b[j] ? 0 : 1));
      if (i + 1 < a.length && j + 1 < b.length && a[i] === b[j + 1] && a[i + 1] === b[j]) best = Math.min(best, go(i + 2, j + 2) + 1);
    }
    memo.set(k, best);
    return best;
  };
  return go(0, 0);
}

const allowed = (a: string, b: string) => {
  const shorter = Math.min(a.length, b.length);
  return shorter >= 9 ? 2 : shorter >= 5 ? 1 : 0;
};

type Owed = { kind: "duplicate" | "alias" | "similar"; label: string } | { kind: "new" };

function owed(label: string, existing: string[], states: Set<string>): Owed {
  const key = keyOf(label);
  const duplicate = existing.find((e) => keyOf(e) === key);
  if (duplicate !== undefined) {
    if (duplicate !== label && duplicate.toLowerCase() !== label.toLowerCase() && /[àèéìòù]/i.test(duplicate + label)) states.add("accents ignored");
    if (existing.some((e) => e !== duplicate && KNOWN_NAMES.some((g) => g.includes(key) && g.includes(keyOf(e))))) states.add("duplicate before alias");
    return { kind: "duplicate", label: duplicate };
  }
  const group = KNOWN_NAMES.find((g) => g.includes(key));
  const alias = group && existing.find((e) => group.includes(keyOf(e)));
  if (alias !== undefined) {
    if (/[^a-z0-9]/i.test(label) || /[^a-z0-9]/i.test(alias)) states.add("alias across spellings");
    return { kind: "alias", label: alias };
  }
  let best: { label: string; distance: number } | undefined;
  for (const e of existing) {
    const distance = edits(key, keyOf(e));
    if (distance <= allowed(key, keyOf(e)) && (!best || distance < best.distance)) best = { label: e, distance };
  }
  if (existing.filter((e) => edits(key, keyOf(e)) <= allowed(key, keyOf(e))).length > 1) states.add("closest of two similar");
  if (existing.some((e) => Math.min(key.length, keyOf(e).length) < 5 && edits(key, keyOf(e)) === 1)) states.add("short labels never similar");
  if (best) {
    if (best.distance === 2) states.add("two edits on a long label");
    return { kind: "similar", label: best.label };
  }
  if (key === "javascript" && existing.some((e) => keyOf(e) === "java")) states.add("Java and JavaScript distinct");
  if (key === "cplusplus" && existing.some((e) => keyOf(e) === "c") && existing.some((e) => keyOf(e) === "csharp")) states.add("C, C++ and C# distinct");
  return { kind: "new" };
}

type Expected = { results: Owed[]; states: string[] };
function model(plan: Cases): Expected {
  const states = new Set<string>();
  const results = plan.cases.map((k) => {
    const result = owed(labelOf(k), k.existing.map((i) => LABELS[i]!), states);
    states.add(result.kind);
    return result;
  });
  return { results, states: [...states] };
}

// ---------------------------------------------------------------- driver and check

async function driver(plan: Cases, observe: (checkpoint: string, value: unknown) => void) {
  plan.cases.forEach((k, i) => {
    try {
      observe(`case ${i}`, classifyLabel(labelOf(k), k.existing.map((j) => LABELS[j]!)));
    } catch (error) {
      observe(`case ${i}`, { threw: String(error) });
    }
  });
}

const LAW = "reference labels";
function check(_plan: Cases, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  for (const o of trace) {
    const verdict = differs(o.checkpoint, LAW, o.value, expected.results[Number(o.checkpoint.slice(5))]);
    if (verdict) return verdict;
  }
  return pass;
}

describe("new reference labels", () => {
  oracleProperty({
    owns: ["lib/utils/reference-labels.ts"],
    id: "reference-labels/classify",
    histories,
    resolve,
    model,
    reached: (_plan: Cases, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states,
    driver,
    law: {
      statement:
        "For every new label and list: a duplicate of the first label equal to it ignoring case, accents, spaces and punctuation ('+' and '#' count); else an alias of the first label that is a known other name of the same thing; else similar to the closest label (first among equally close) within one edit for labels of 5 to 8 letters and two from 9, never shorter; else new.",
      authority: AUTHORITY,
      limits: "The known names are the ones this oracle lists; a label is compared with its own category's list only.",
    },
    check,
    calibrations: [
      {
        name: "Java and JavaScript called similar",
        law: LAW,
        history: { constructed: "the decision's examples" },
        corrupt: (trace) => trace.map((o) => (o.checkpoint === "case 3" ? { ...o, value: { kind: "similar", label: "Java" } } : o)),
      },
      {
        name: "C++ taken for C",
        law: LAW,
        history: { constructed: "the decision's examples" },
        corrupt: (trace) => trace.map((o) => (o.checkpoint === "case 4" ? { ...o, value: { kind: "duplicate", label: "C" } } : o)),
      },
    ],
  });
});
