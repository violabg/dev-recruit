/**
 * Reference labels: whether a new label repeats one already in its list.
 *
 * - duplicate: the same label once letter case, accents, spaces and
 *   punctuation are ignored ("+" and "#" count, so C, C++ and C# differ);
 * - alias: another known name of the same thing (JS and JavaScript);
 * - similar: within one edit (a letter added, removed, changed, or two
 *   swapped) for labels of 5 to 8 letters, two from 9, never shorter;
 * - new: anything else (Java and JavaScript).
 *
 * The first matching label wins; among similar ones, the closest.
 */

/** How a new label stands against the list: the same, a known other name, close in spelling, or new */
export type LabelMatch =
  | { kind: "duplicate" | "alias" | "similar"; label: string }
  | { kind: "new" };

/** A label that needs confirmation: a known other name or a close spelling of an item */
export type UnconfirmedLabel = { kind: "alias" | "similar"; label: string };

/** Known other names of the same thing, as comparison keys */
const ALIAS_GROUPS = [
  ["javascript", "js", "ecmascript"],
  ["typescript", "ts"],
  ["cplusplus", "cpp"],
  ["csharp", "cs"],
  ["go", "golang"],
  ["python", "py"],
  ["postgresql", "postgres", "psql"],
  ["sqlserver", "mssql", "microsoftsqlserver"],
  ["mongodb", "mongo"],
  ["react", "reactjs"],
  ["vuejs", "vue"],
  ["nodejs", "node"],
  ["nextjs", "next"],
  ["angular", "angular2"],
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

/** The label without case, accents, spaces or punctuation; "+" and "#" spelled out */
export function labelKey(label: string): string {
  return label
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\+/g, "plus")
    .replace(/#/g, "sharp")
    .replace(/[^a-z0-9]/g, "");
}

/** Optimal string alignment distance: letters added, removed, changed, or two neighbours swapped */
function distance(a: string, b: string): number {
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const swap = a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? rows[i - 2]![j - 2]! + 1 : Infinity;
      row.push(Math.min(rows[i - 1]![j]! + 1, row[j - 1]! + 1, rows[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1), swap));
    }
    rows.push(row);
  }
  return rows[a.length]![b.length]!;
}

export function classifyLabel(label: string, existing: readonly string[]): LabelMatch {
  const key = labelKey(label);
  const keys = existing.map(labelKey);

  const same = keys.indexOf(key);
  if (same >= 0) return { kind: "duplicate", label: existing[same]! };

  const group = ALIAS_GROUPS.find((names) => names.includes(key)) ?? [];
  const alias = keys.findIndex((other) => group.includes(other));
  if (alias >= 0) return { kind: "alias", label: existing[alias]! };

  let closest: { label: string; edits: number } | undefined;
  keys.forEach((other, index) => {
    const shorter = Math.min(key.length, other.length);
    const limit = shorter >= 9 ? 2 : shorter >= 5 ? 1 : 0;
    const edits = distance(key, other);
    if (edits <= limit && (!closest || edits < closest.edits)) closest = { label: existing[index]!, edits };
  });
  return closest ? { kind: "similar", label: closest.label } : { kind: "new" };
}
