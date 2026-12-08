import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatDateTime,
  formatDayMonth,
  formatLongDate,
  formatLongDateTime,
  formatOptional,
  formatTime,
} from "@/lib/utils/dates";

// 23:30 UTC is already the next day in Rome
const LATE = "2026-12-05T23:30:00.000Z";

describe("dates", () => {
  it("formats in the Rome time zone, whatever the server zone", () => {
    expect(formatDate(LATE)).toBe("06/12/2026");
    expect(formatTime(LATE)).toBe("00:30");
  });

  it("offers the shared Italian formats", () => {
    const date = new Date("2026-06-15T12:05:00.000Z");
    expect(formatDateTime(date)).toBe("15/06/26, 14:05");
    expect(formatDayMonth(date)).toBe("15 giu");
    expect(formatLongDate(date)).toBe("15 giugno 2026");
    expect(formatLongDateTime(date)).toBe("15 giugno 2026, 14:05");
  });

  it("shows a dash for a missing date", () => {
    expect(formatOptional(null)).toBe("—");
    expect(formatOptional(undefined, formatLongDate, "Mai")).toBe("Mai");
  });
});
