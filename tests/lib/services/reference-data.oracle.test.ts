/**
 * This oracle owns how the reference lists change. It owns the writes of
 * lib/services/reference-data.ts.
 *
 * ```ts
 * createReferenceData(anna, { category: "framework", label: " react " })   // → refused: «React» è già nell'elenco
 * createReferenceData(anna, { category: "framework", label: "ReactJS" })   // → { unconfirmed: { kind: "alias", label: "React" } }, nothing added
 * createReferenceData(anna, { …, label: "ReactJS" }, true)                  // → added
 * updateReferenceData(admin, "rd2", { label: "React" })                     // → refused: «React» è già nell'elenco
 * reorderReferenceData(admin, ["rd2", "rd1", "gone"])                       // → refused: Elemento non trovato, and the order stays
 * ```
 *
 * The law, from decision 15 by Paolo Bernardini (GitHub violabg),
 * 2026-12-12 (next-steps/PERMISSIONS_DECISIONS.md): "Reference data …:
 * everyone may add, with duplicate detection (case/punctuation equal →
 * block; known alias → suggest existing; similar → warn and confirm;
 * distinct like Java/JavaScript → allow). Edit, reorder, delete: admin
 * only." For every sequence of writes, compared only with the items of the
 * same category: adding a label equal to an item (case, spaces,
 * punctuation) is refused naming it; adding another name or a close
 * spelling of an item adds nothing and returns that item until confirmed,
 * then adds it; any other label is added, without surrounding spaces;
 * renaming an item to a label equal to another item is refused, while any
 * other rename (its own label, another name, a close spelling) is saved,
 * without surrounding spaces; a change without a label (deactivating) is
 * saved as it is; deleting removes the item; reordering numbers the items
 * in the given order; every accepted write returns the category; a refused
 * one changes nothing.
 *
 * Two admins can work on the same list, so a write can name an item that is
 * gone. Decision by Paolo Bernardini (GitHub violabg), 2026-12-24: editing,
 * deleting or reordering a reference item that does not exist is refused
 * with "Elemento non trovato". A reorder is one write: with a missing item
 * at its end, the items before it keep the order they had.
 *
 * How the oracle knows. The model keeps the lists as plain rows and knows
 * how each label of a small vocabulary stands to the others (written here,
 * not computed: the comparison itself is the reference-labels oracle's);
 * the driver runs the real service as an admin on the in-memory database
 * (tests/mocks/memory-prisma.ts) and reads the lists back after each write.
 * Who may write is the access oracle's.
 *
 * Limits: the vocabulary below; the first matching item is the one with the
 * lowest order.
 */
import { oracleProperty, differs, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import fc from "fast-check";
import { describe, vi } from "vitest";
import { memoryPrisma } from "../../mocks/memory-prisma";
import { checkProjectedReads, projectedReads } from "../../mocks/projected-reads";

vi.mock("@/lib/db", async () => ({
  db: (await import("../../mocks/memory-prisma")).memoryPrisma.db,
}));

import { createReferenceData, deleteReferenceData, reorderReferenceData, updateReferenceData } from "@/lib/services/reference-data";

const AUTHORITY =
  'Decision by Paolo Bernardini (GitHub violabg), 2026-12-24: editing, deleting or reordering a reference item that does not exist is refused with "Elemento non trovato". Decision 15 by Paolo Bernardini (GitHub violabg), 2026-12-12, next-steps/PERMISSIONS_DECISIONS.md: "everyone may add, with duplicate detection (case/punctuation equal → block; known alias → suggest existing; similar → warn and confirm; distinct like Java/JavaScript → allow). Edit, reorder, delete: admin only."';

/** How each label stands: the same as (`same`), another name of (`thing`), close in spelling to (`near`) */
const VOCABULARY: Record<string, { same: string; thing?: string; near?: string[] }> = {
  React: { same: "react", thing: "react", near: ["reakt"] },
  react: { same: "react", thing: "react", near: ["reakt"] },
  "Re-act": { same: "react", thing: "react", near: ["reakt"] },
  ReactJS: { same: "reactjs", thing: "react" },
  Reakt: { same: "reakt", near: ["react"] },
  Vue: { same: "vue", thing: "vue" },
  "Vue.js": { same: "vuejs", thing: "vue" },
  Svelte: { same: "svelte", near: ["svelt"] },
  Svelt: { same: "svelt", near: ["svelte"] },
  Kotlin: { same: "kotlin" },
  JavaScript: { same: "javascript", thing: "js" },
  JS: { same: "js", thing: "js" },
  ECMAScript: { same: "ecmascript", thing: "js" },
};
/** What people type: the vocabulary, some with spaces around */
const TYPED = [...Object.keys(VOCABULARY), " react ", "Kotlin  "];
const CATEGORIES = ["framework", "tool"] as const;
const SEED = [
  { id: "rd1", category: "framework", label: "React", order: 0 },
  { id: "rd2", category: "framework", label: "Vue", order: 1 },
  { id: "rd3", category: "tool", label: "Svelte", order: 0 },
];

/** A write: add (label, category, confirmed), rename, deactivate or delete the `target`-th item (one past the end: a missing one), reorder (rotate) a category, with a missing item last when `target` is one past the end */
type Write = { op: "add" | "rename" | "deactivate" | "delete" | "reorder"; label: number; category: number; confirmed: boolean; target: number };
type History = { writes: Write[] };

const resolve = (history: History) => history;

const w = (op: Write["op"], label: string, category: string, confirmed = false, target = 0): Write => ({
  op,
  label: TYPED.indexOf(label),
  category: (CATEGORIES as readonly string[]).indexOf(category),
  confirmed,
  target,
});

const constructed = [
  {
    name: "the decision's examples",
    enters: ["duplicate refused", "alias waits for confirmation", "similar waits for confirmation", "confirmed alias added", "confirmed similar added", "new label added", "spaces removed", "other category not compared"],
    build: (): History => ({
      writes: [
        w("add", " react ", "framework"),
        w("add", "ReactJS", "framework"),
        w("add", "ReactJS", "framework", true),
        w("add", "Svelt", "tool"),
        w("add", "Svelt", "tool", true),
        w("add", "Kotlin  ", "framework"),
        w("add", "React", "tool"),
      ],
    }),
  },
  {
    name: "renames, deletes and order",
    enters: ["rename to another item refused", "rename to own label saved", "rename to a close spelling saved", "rename of a missing item refused", "item deleted", "item deactivated", "list reordered", "added after a delete"],
    build: (): History => ({
      writes: [
        w("rename", "React", "framework", false, 1),
        w("rename", "Re-act", "framework", false, 0),
        w("rename", "Reakt", "framework", false, 1),
        w("rename", "Kotlin", "framework", false, 2),
        w("delete", "Kotlin", "framework", false, 1),
        w("deactivate", "Kotlin", "tool", false, 0),
        w("add", "Vue.js", "framework"),
        w("reorder", "Kotlin", "tool"),
        w("reorder", "Kotlin", "framework"),
      ],
    }),
  },
];

constructed.push({
  name: "the first item by order",
  enters: ["first by order, not by insertion"],
  build: (): History => ({
    writes: [
      w("add", "JavaScript", "tool"),
      w("add", "JS", "tool", true),
      w("reorder", "Kotlin", "tool"),
      w("reorder", "Kotlin", "tool"),
      w("add", "ECMAScript", "tool"),
    ],
  }),
});

constructed.push({
  name: "writes on an item that is gone",
  enters: ["rename of a missing item refused", "delete of a missing item refused", "change of a missing item refused", "reorder with a missing item refused"],
  build: (): History => ({
    writes: [
      w("rename", "Kotlin", "framework", false, 2),
      w("delete", "Kotlin", "framework", false, 2),
      w("deactivate", "Kotlin", "framework", false, 2),
      w("reorder", "Kotlin", "framework", false, 2),
    ],
  }),
});

const histories = {
  arbitrary: fc.record({
    writes: fc.array(
      fc.record({
        op: fc.constantFrom("add", "rename", "deactivate", "delete", "reorder"),
        label: fc.nat(TYPED.length - 1),
        category: fc.nat(CATEGORIES.length - 1),
        confirmed: fc.boolean(),
        target: fc.nat(4),
      }),
      { minLength: 1, maxLength: 10 },
    ),
  }),
  states: [...new Set(constructed.flatMap((c) => c.enters))],
  runs: 120,
  fixedSeeds: [20261213],
  constructed,
};

// ---------------------------------------------------------------- model

/** What a write on an item that is gone answers */
const MISSING = "Elemento non trovato";

type Row = { id: string; category: string; label: string; order: number; active: boolean };
type Outcome = { returned?: unknown; error?: string };
type Lists = Record<string, string[]>;
type Step = { outcome: Outcome; lists: Lists };
type Expected = { steps: Step[]; states: string[] };

const inOrder = (rows: Row[], category: string) => rows.filter((r) => r.category === category).sort((a, b) => a.order - b.order);
/** Each category's labels in order, an inactive one marked */
const listsOf = (rows: Row[]): Lists =>
  Object.fromEntries(CATEGORIES.map((c) => [c, inOrder(rows, c).map((r) => (r.active ? r.label : `${r.label} (inattiva)`))]));
/** The item a write targets: by position in its category, or none one past the end */
const targetOf = (rows: Row[], write: Write) => {
  const list = inOrder(rows, CATEGORIES[write.category]!);
  return list[write.target % (list.length + 1)];
};

function relation(label: string, items: Row[]): { kind: "duplicate" | "alias" | "similar"; label: string } | undefined {
  const me = VOCABULARY[label]!;
  const of = (row: Row) => VOCABULARY[row.label]!;
  const same = items.find((r) => of(r).same === me.same);
  if (same) return { kind: "duplicate", label: same.label };
  const alias = me.thing ? items.find((r) => of(r).thing === me.thing) : undefined;
  if (alias) return { kind: "alias", label: alias.label };
  const near = items.find((r) => me.near?.includes(of(r).same));
  return near ? { kind: "similar", label: near.label } : undefined;
}

function model(history: History): Expected {
  let rows: Row[] = SEED.map((r) => ({ ...r, active: true }));
  const states = new Set<string>();
  const steps: Step[] = history.writes.map((write, index) => {
    const category = CATEGORIES[write.category]!;
    const typed = TYPED[write.label]!;
    const label = typed.trim();
    let outcome: Outcome;
    if (write.op === "add") {
      const match = relation(label, inOrder(rows, category));
      const byInsertion = relation(label, rows.filter((r) => r.category === category));
      if (match && byInsertion && match.label !== byInsertion.label) states.add("first by order, not by insertion");
      if (match?.kind === "duplicate") {
        outcome = { error: `«${match.label}» è già nell'elenco` };
        states.add("duplicate refused");
      } else if (match && !write.confirmed) {
        outcome = { returned: { category, unconfirmed: match } };
        states.add(`${match.kind} waits for confirmation`);
      } else {
        rows.push({ id: `new-${index}`, category, label, order: 10 + index, active: true });
        outcome = { returned: { category } };
        states.add(match ? `confirmed ${match.kind} added` : "new label added");
        if (typed !== label) states.add("spaces removed");
        if (relation(label, rows.filter((r) => r.category !== category))) states.add("other category not compared");
        if (history.writes.slice(0, index).some((other) => other.op === "delete")) states.add("added after a delete");
      }
    } else if (write.op === "reorder") {
      const list = inOrder(rows, category);
      if (targetOf(rows, write)) {
        const rotated = [...list.slice(1), ...list.slice(0, 1)];
        rotated.forEach((row, order) => (row.order = order));
        outcome = { returned: undefined };
        if (list.length > 1) states.add("list reordered");
      } else {
        outcome = { error: MISSING };
        // With one item or none the order could not show a write kept by mistake
        if (list.length > 1) states.add("reorder with a missing item refused");
      }
    } else {
      const target = targetOf(rows, write);
      if (!target) {
        outcome = { error: MISSING };
        states.add(`${write.op === "deactivate" ? "change" : write.op} of a missing item refused`);
      } else if (write.op === "delete") {
        rows = rows.filter((r) => r !== target);
        outcome = { returned: category };
        states.add("item deleted");
      } else if (write.op === "deactivate") {
        target.active = false;
        outcome = { returned: category };
        states.add("item deactivated");
      } else {
        const match = relation(label, inOrder(rows, category).filter((r) => r !== target));
        if (match?.kind === "duplicate") {
          outcome = { error: `«${match.label}» è già nell'elenco` };
          states.add("rename to another item refused");
        } else {
          if (VOCABULARY[label]!.same === VOCABULARY[target.label]!.same) states.add("rename to own label saved");
          if (match?.kind === "similar") states.add("rename to a close spelling saved");
          target.label = label;
          outcome = { returned: category };
        }
      }
    }
    return { outcome, lists: listsOf(rows) };
  });
  return { steps, states: [...states] };
}

// ---------------------------------------------------------------- driver

const ADMIN = { userId: "admin", role: "admin" as const };

function readRows(): Row[] {
  return (memoryPrisma.snapshot().referenceData ?? []).map((r) => ({
    id: String(r.id),
    category: String(r.category),
    label: String(r.label),
    order: Number(r.order),
    active: r.isActive === true,
  }));
}

async function driver(history: History, observe: (checkpoint: string, value: unknown) => void) {
  memoryPrisma.load({
    user: [{ id: "admin", name: "Admin", actor: "admin", role: "admin", banned: false, emailVerified: true }],
    referenceData: SEED.map((r) => ({ ...r, isActive: true })),
  });
  for (const [index, write] of history.writes.entries()) {
    const category = CATEGORIES[write.category]!;
    const rows = readRows();
    let outcome: Outcome;
    try {
      if (write.op === "add") {
        outcome = { returned: await createReferenceData(ADMIN, { category, label: TYPED[write.label]!, isActive: true, order: 10 + index }, write.confirmed) };
      } else if (write.op === "reorder") {
        const list = inOrder(rows, category);
        const rotated = [...list.slice(1), ...list.slice(0, 1)].map((r) => r.id);
        outcome = { returned: await reorderReferenceData(ADMIN, targetOf(rows, write) ? rotated : [...rotated, "rd-missing"]) };
      } else {
        const id = targetOf(rows, write)?.id ?? "rd-missing";
        outcome = {
          returned:
            write.op === "delete"
              ? await deleteReferenceData(ADMIN, id)
              : await updateReferenceData(ADMIN, id, write.op === "deactivate" ? { isActive: false } : { label: TYPED[write.label]! }),
        };
      }
    } catch (error) {
      outcome = { error: String((error as Error).message ?? error) };
    }
    observe(`step ${index}`, { outcome, lists: listsOf(readRows()) } satisfies Step);
  }
}

const LAW = "reference lists";
function check(_history: History, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  for (const o of trace) {
    const verdict = differs(o.checkpoint, LAW, o.value, expected.steps[Number(o.checkpoint.slice(5))]);
    if (verdict) return verdict;
  }
  return pass;
}

const editStep = (trace: ReadonlyArray<Observation>, index: number, edit: (seen: Step) => Step) =>
  trace.map((o) => (o.checkpoint === `step ${index}` ? { ...o, value: edit(structuredClone(o.value) as Step) } : o));

describe("reference lists", () => {
  oracleProperty({
    owns: [
      "lib/services/reference-data.ts#createReferenceData",
      "lib/services/reference-data.ts#updateReferenceData",
      "lib/services/reference-data.ts#deleteReferenceData",
      "lib/services/reference-data.ts#reorderReferenceData",
    ],
    id: "reference-data/labels",
    histories,
    resolve,
    model,
    reached: (_history: History, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states,
    driver,
    law: {
      statement:
        "For every sequence of writes, compared only within the category: adding a label equal to an item is refused naming it; another name or a close spelling of an item adds nothing and returns that item until confirmed; any other label is added trimmed; renaming to a label equal to another item is refused, any other rename is saved trimmed; editing, deleting or reordering a missing item is refused with «Elemento non trovato»; a change without a label is saved as it is; delete removes the item; reorder numbers the items in the given order; accepted writes return the category; refused ones change nothing.",
      authority: AUTHORITY,
      limits: "The vocabulary of this oracle; the first matching item is the one with the lowest order; who may write is the access oracle's.",
    },
    check,
    calibrations: [
      {
        name: "an alias added without confirmation",
        law: LAW,
        history: { constructed: "the decision's examples" },
        corrupt: (trace) =>
          editStep(trace, 1, (seen) => {
            seen.outcome = { returned: { category: "framework" } };
            seen.lists.framework!.push("ReactJS");
            return seen;
          }),
      },
      {
        name: "a rename onto another item saved",
        law: LAW,
        history: { constructed: "renames, deletes and order" },
        corrupt: (trace) =>
          editStep(trace, 0, (seen) => {
            seen.outcome = { returned: "framework" };
            seen.lists.framework = ["React", "React"];
            return seen;
          }),
      },
      {
        name: "a refused reorder that keeps the items it had already moved",
        law: LAW,
        history: { constructed: "writes on an item that is gone" },
        corrupt: (trace) =>
          editStep(trace, 3, (seen) => {
            seen.lists.framework!.reverse();
            return seen;
          }),
      },
    ],
  });
});

describe("reads of reference-data", () => {
  oracleProperty({
    owns: [
      "lib/services/reference-data.ts#createReferenceData",
      "lib/services/reference-data.ts#deleteReferenceData",
      "lib/services/reference-data.ts#reorderReferenceData",
      "lib/services/reference-data.ts#updateReferenceData",
    ],
    ...projectedReads({ id: "reference-data/projected-reads", histories, resolve, driver }),
    check: checkProjectedReads,
  });
});
