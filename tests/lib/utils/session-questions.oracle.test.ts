/**
 * This oracle owns how an AI proposal of personalized questions joins the
 * questions a session already has. It owns lib/utils/session-questions.ts.
 *
 * ```ts
 * mergeProposal([{ text: "Parlami di React" }], [{ text: "parlami di react!" }, { text: "Hai usato Go?" }], "add")
 * // → ["Parlami di React", "Hai usato Go?"]: the existing one kept, the duplicate dropped
 * mergeProposal([{ text: "Parlami di React" }], [{ text: "Hai usato Go?" }], "replace")
 * // → ["Hai usato Go?"]
 * ```
 *
 * The law, from decision 5 by Paolo Bernardini (GitHub violabg),
 * 2026-12-12 (next-steps/PERMISSIONS_DECISIONS.md): "AI proposal opens in a
 * preview: keep existing questions, pick which to add, edit before
 * confirming, no duplicates, full replace only with explicit confirmation."
 * For every list of existing questions and every picked, possibly edited,
 * proposal: adding gives the existing questions, unchanged and in order,
 * followed by the picked proposals in order, trimmed, leaving out one with
 * no words and one that has the same words as a question before it;
 * replacing gives the picked proposals the same way, with no existing
 * question. Same words: equal once letter case, accents, punctuation and
 * spacing are ignored ("Perché React?" and "perche react" are the same,
 * "Java" and "JavaScript" are not).
 *
 * How the oracle knows. Questions are built from a small vocabulary of
 * words, each written with a random case, accents and punctuation; the
 * model compares the word lists, not the spellings.
 *
 * Limits: the preview's selection and editing are UI, not driven here; the
 * full replace needs the explicit confirmation the editor asks.
 */
import { oracleProperty, differs, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import fc from "fast-check";
import { describe } from "vitest";
import { isDuplicateQuestion, mergeProposal, type SessionQuestion } from "@/lib/utils/session-questions";

const AUTHORITY =
  'Decision 5 by Paolo Bernardini (GitHub violabg), 2026-12-12, next-steps/PERMISSIONS_DECISIONS.md: "AI proposal opens in a preview: keep existing questions, pick which to add, edit before confirming, no duplicates, full replace only with explicit confirmation."';

/** Words and the ways each can be written */
const WORDS: Record<string, string[]> = {
  perche: ["perché", "Perche", "PERCHÉ", "perchè"],
  react: ["React", "react", "REACT"],
  java: ["Java", "java"],
  javascript: ["JavaScript", "javascript"],
  progetto: ["progetto", "Progetto"],
  "2023": ["2023"],
  citta: ["città", "Citta"],
};
const WORD_KEYS = Object.keys(WORDS);
const GLUE = [" ", "  ", ", ", " - ", "? ", "! ", "… "];

type Spelled = { words: Array<{ word: number; spelling: number }>; glue: number[]; lead: number; tail: number };
type Spec = { spelled: Spelled; origin: number };
type Case = { existing: Spec[]; picked: Spec[]; mode: "add" | "replace" };
type Cases = { cases: Case[] };

const ORIGINS = ["cv", "resume_gap", "manual", "live"] as const;
const spelledArbitrary = fc.record({
  words: fc.array(fc.record({ word: fc.nat(WORD_KEYS.length - 1), spelling: fc.nat(3) }), { maxLength: 3 }),
  glue: fc.array(fc.nat(GLUE.length - 1), { minLength: 3, maxLength: 3 }),
  lead: fc.nat(2),
  tail: fc.nat(3),
});
const specArbitrary = fc.record({ spelled: spelledArbitrary, origin: fc.nat(ORIGINS.length - 1) });
const caseArbitrary = fc.record({
  existing: fc.array(specArbitrary, { maxLength: 4 }),
  picked: fc.array(specArbitrary, { maxLength: 5 }),
  mode: fc.constantFrom("add" as const, "replace" as const),
});

const LEADS = ["", " ", "\n"];
const TAILS = ["", "?", " ", "!?"];
const textOf = (s: Spelled) => {
  const words = s.words.map((w) => {
    const spellings = WORDS[WORD_KEYS[w.word]!]!;
    return spellings[w.spelling % spellings.length]!;
  });
  return LEADS[s.lead]! + words.map((w, i) => (i === 0 ? w : GLUE[s.glue[i - 1]!]! + w)).join("") + TAILS[s.tail]!;
};
const wordsOf = (s: Spelled) => s.words.map((w) => WORD_KEYS[w.word]!).join(" ");
const question = (spec: Spec): SessionQuestion => ({ text: textOf(spec.spelled), origin: ORIGINS[spec.origin]! });

// ---------------------------------------------------------------- model

type Expected = { results: SessionQuestion[][]; duplicates: boolean[][]; states: string[] };

function model(plan: Cases): Expected {
  const states = new Set<string>();
  const results: SessionQuestion[][] = [];
  const duplicates: boolean[][] = [];
  for (const c of plan.cases) {
    const result: Array<{ q: SessionQuestion; words: string }> = c.mode === "add" ? c.existing.map((spec) => ({ q: question(spec), words: wordsOf(spec.spelled) })) : [];
    if (c.mode === "replace" && c.existing.length) states.add("existing replaced");
    if (c.mode === "add" && c.existing.length) states.add("existing kept");
    for (const spec of c.picked) {
      const words = wordsOf(spec.spelled);
      if (!words) {
        states.add("proposal with no words left out");
        continue;
      }
      if (result.some((r) => r.words === words)) {
        states.add(c.existing.some((e) => wordsOf(e.spelled) === words) && c.mode === "add" ? "duplicate of an existing question left out" : "duplicate among the proposals left out");
        continue;
      }
      if (textOf(spec.spelled) !== textOf(spec.spelled).trim()) states.add("proposal trimmed");
      result.push({ q: { ...question(spec), text: textOf(spec.spelled).trim() }, words });
      states.add("proposal added");
    }
    if (c.picked.some((p) => p.spelled.words.some((w) => w.spelling > 0))) states.add("other spelling of the same words");
    results.push(result.map((r) => r.q));
    duplicates.push(c.picked.map((p) => c.existing.some((e) => wordsOf(e.spelled) === wordsOf(p.spelled))));
  }
  return { results, duplicates, states: [...states] };
}

async function driver(plan: Cases, observe: (checkpoint: string, value: unknown) => void) {
  plan.cases.forEach((c, i) => {
    const existing = c.existing.map(question);
    try {
      observe(`case ${i}`, {
        result: mergeProposal(existing, c.picked.map(question), c.mode),
        duplicates: c.picked.map((p) => isDuplicateQuestion(question(p).text, existing)),
      });
    } catch (error) {
      observe(`case ${i}`, { result: `threw: ${String(error)}`, duplicates: `threw: ${String(error)}` });
    }
  });
}

const LAW = "merge";
function check(_plan: Cases, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  for (const o of trace) {
    const i = Number(o.checkpoint.slice(5));
    const seen = o.value as { result: unknown; duplicates: unknown };
    const verdict = differs(`${o.checkpoint} questions`, LAW, seen.result, expected.results[i]) ?? differs(`${o.checkpoint} duplicates`, LAW, seen.duplicates, expected.duplicates[i]);
    if (verdict) return verdict;
  }
  return pass;
}

const w = (word: string, spelling = 0) => ({ word: WORD_KEYS.indexOf(word), spelling });
const sp = (words: Array<{ word: number; spelling: number }>, rest: Partial<Spelled> = {}): Spelled => ({ words, glue: [0, 0, 0], lead: 0, tail: 0, ...rest });

const constructed = [
  {
    name: "proposal added to existing questions",
    enters: ["existing kept", "proposal added", "duplicate of an existing question left out", "duplicate among the proposals left out", "other spelling of the same words", "proposal trimmed", "proposal with no words left out"],
    build: (): Cases => ({
      cases: [
        {
          existing: [{ spelled: sp([w("perche"), w("react")], { tail: 1 }), origin: 2 }],
          picked: [
            { spelled: sp([w("perche", 1), w("react", 1)], { glue: [2, 0, 0] }), origin: 0 },
            { spelled: sp([w("java")], { lead: 1 }), origin: 1 },
            { spelled: sp([w("javascript")]), origin: 0 },
            { spelled: sp([w("java", 1)], { tail: 3 }), origin: 0 },
            { spelled: sp([], { tail: 1 }), origin: 0 },
          ],
          mode: "add",
        },
      ],
    }),
  },
  {
    name: "everything replaced",
    enters: ["existing replaced", "proposal added"],
    build: (): Cases => ({ cases: [{ existing: [{ spelled: sp([w("progetto")]), origin: 2 }], picked: [{ spelled: sp([w("citta"), w("2023")]), origin: 0 }], mode: "replace" }] }),
  },
];

const histories = {
  arbitrary: fc.record({ cases: fc.array(caseArbitrary, { minLength: 1, maxLength: 4 }) }),
  states: [...new Set(constructed.flatMap((c) => c.enters))],
  runs: 100,
  fixedSeeds: [20261213],
  constructed,
};

describe("an AI proposal joins the session questions", () => {
  oracleProperty({
    owns: ["lib/utils/session-questions.ts"],
    id: "session-questions/merge",
    histories,
    resolve: (plan: Cases) => plan,
    model,
    reached: (_plan: Cases, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states,
    driver,
    law: {
      statement:
        "For every list of existing questions and every picked, edited proposal: adding gives the existing questions unchanged and in order, then the picked proposals in order, trimmed, leaving out one with no words or with the same words as a question before it; replacing gives the picked proposals the same way and no existing question. Same words: equal ignoring letter case, accents, punctuation and spacing.",
      authority: AUTHORITY,
      limits: "The preview's selection and the explicit confirmation of a full replace are UI, not driven here.",
    },
    check,
    calibrations: [
      {
        name: "a re-spelled duplicate added",
        law: LAW,
        history: { constructed: "proposal added to existing questions" },
        corrupt: (trace) =>
          trace.map((o) => {
            const seen = o.value as { result: SessionQuestion[]; duplicates: boolean[] };
            return { ...o, value: { ...seen, result: [...seen.result, { text: "Perche, react", origin: "cv" }] } };
          }),
      },
      {
        name: "Java taken for JavaScript",
        law: LAW,
        history: { constructed: "proposal added to existing questions" },
        corrupt: (trace) =>
          trace.map((o) => {
            const seen = o.value as { result: SessionQuestion[]; duplicates: boolean[] };
            return { ...o, value: { ...seen, result: seen.result.filter((q) => q.text !== "JavaScript") } };
          }),
      },
    ],
  });
});
