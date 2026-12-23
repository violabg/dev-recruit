/**
 * The submitted feedbacks of a session side by side: one row per item, one
 * cell per interviewer. An item nobody ticked or commented is a gap.
 */

export type ReportItem = {
  text: string;
  kind: string;
  checked: boolean;
  note: string | null;
};

export type ReportRow = {
  key: string;
  text: string;
  /** One per feedback, in order; null when that feedback has no such item */
  cells: (ReportItem | null)[];
  covered: boolean;
};

export type FeedbackReport = { checklist: ReportRow[]; questions: ReportRow[] };

export function buildFeedbackReport(
  feedbacks: readonly { items: readonly ReportItem[] }[],
): FeedbackReport {
  const rows = new Map<string, ReportRow & { kind: string }>();

  feedbacks.forEach((feedback, column) => {
    const seen = new Map<string, number>();
    for (const item of feedback.items) {
      const name = `${item.kind}:${item.text}`;
      // The same text twice in one feedback is two rows
      const nth = seen.get(name) ?? 0;
      seen.set(name, nth + 1);
      const key = `${name}:${nth}`;
      const row = rows.get(key) ?? {
        key,
        kind: item.kind,
        text: item.text,
        cells: feedbacks.map(() => null),
        covered: false,
      };
      row.cells[column] = item;
      row.covered ||= item.checked || Boolean(item.note?.trim());
      rows.set(key, row);
    }
  });

  const all = [...rows.values()];
  return {
    checklist: all.filter((row) => row.kind === "checklist"),
    questions: all.filter((row) => row.kind !== "checklist"),
  };
}

/** What no interviewer covered, in words; null when nothing is missing. */
export function reportGapsLabel(report: FeedbackReport): string | null {
  const gaps = (rows: ReportRow[]) => rows.filter((row) => !row.covered).length;
  const checks = gaps(report.checklist);
  const questions = gaps(report.questions);
  const total = checks + questions;
  if (total === 0) return null;

  const parts = [
    checks > 0 && `${checks} ${checks === 1 ? "voce" : "voci"} da verificare`,
    questions > 0 && `${questions} ${questions === 1 ? "domanda" : "domande"}`,
  ].filter(Boolean);
  return `${parts.join(" e ")} ${
    total === 1 ? "non è stata coperta" : "non sono state coperte"
  } da nessuno.`;
}
