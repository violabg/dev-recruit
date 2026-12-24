import { changeLines } from "@/lib/presentation/history";
import { describe, expect, it } from "vitest";

describe("changeLines", () => {
  it("shows stored dates in Rome time, whatever the server's zone is", () => {
    const row = (date: string) => ({
      phaseSession: { s1: { scheduledAt: { $date: date } } },
    });

    const [line] = changeLines(
      row("2026-12-24T17:30:00.000Z"),
      row("2026-07-01T23:30:00.000Z"),
    );

    expect(line?.columns).toEqual([
      {
        column: "scheduledAt",
        before: "24/12/26, 18:30",
        after: "02/07/26, 01:30",
      },
    ]);
  });
});
