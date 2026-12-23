import {
  buildFeedbackReport,
  reportGapsLabel,
  type ReportItem,
} from "@/lib/utils/feedback-report";
import { describe, expect, it } from "vitest";

const item = (
  text: string,
  kind: string,
  checked = false,
  note: string | null = null,
): ReportItem => ({ text, kind, checked, note });

describe("buildFeedbackReport", () => {
  it("keeps every item and pairs the interviewers by text", () => {
    const report = buildFeedbackReport([
      { items: [item("REST", "checklist", true), item("Test", "checklist")] },
      { items: [item("Test", "checklist"), item("REST", "checklist")] },
    ]);
    expect(report.checklist.map((row) => [row.text, row.covered])).toEqual([
      ["REST", true],
      ["Test", false],
    ]);
    expect(report.checklist[0].cells.map((cell) => cell?.checked)).toEqual([
      true,
      false,
    ]);
  });

  it("separates the same text by kind and by occurrence", () => {
    const report = buildFeedbackReport([
      {
        items: [
          item("REST", "checklist"),
          item("REST", "question"),
          item("REST", "question"),
        ],
      },
    ]);
    expect(report.checklist).toHaveLength(1);
    expect(report.questions).toHaveLength(2);
  });

  it("counts what nobody ticked or commented", () => {
    const report = buildFeedbackReport([
      {
        items: [
          item("REST", "checklist"),
          item("Test", "checklist", false, "Da rivedere"),
          item("Perché?", "question"),
        ],
      },
    ]);
    expect(reportGapsLabel(report)).toBe(
      "1 voce da verificare e 1 domanda non sono state coperte da nessuno.",
    );
  });

  it("says nothing when everything is covered", () => {
    expect(
      reportGapsLabel(
        buildFeedbackReport([{ items: [item("REST", "checklist", true)] }]),
      ),
    ).toBeNull();
  });
});
