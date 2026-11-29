import {
  APP_TIME_ZONE,
  buildSessionIcs,
  buildSessionSummary,
  dayKey,
  formatSessionDateTime,
  isTodayOrTomorrow,
  sessionIcsFileName,
  type SessionInviteData,
} from "@/lib/utils/session-calendar";

const base: SessionInviteData = {
  sessionId: "sess-1",
  title: "Fase tecnica",
  scheduledAt: new Date("2026-11-17T09:30:00.000Z"),
  durationMinutes: 60,
  meetingUrl: "https://teams.microsoft.com/l/meetup-join/demo",
  sequence: 0,
  status: "scheduled",
  interviewers: [{ name: "Marco Rossi", email: "marco@example.com" }],
};

describe("dayKey", () => {
  it("returns the Rome calendar day of an instant", () => {
    // 23:30 UTC is the next day in Rome (winter time)
    expect(dayKey(new Date("2026-01-10T23:30:00.000Z"))).toBe("2026-01-11");
  });

  it("accepts an ISO string", () => {
    expect(dayKey("2026-06-01T10:00:00.000Z")).toBe("2026-06-01");
  });

  it("uses the project time zone by default", () => {
    expect(APP_TIME_ZONE).toBe("Europe/Rome");
  });
});

describe("isTodayOrTomorrow", () => {
  const now = new Date("2026-11-17T10:00:00.000Z");

  it("is true for today and tomorrow in Rome", () => {
    expect(isTodayOrTomorrow(new Date("2026-11-17T12:00:00.000Z"), now)).toBe(
      true,
    );
    expect(isTodayOrTomorrow(new Date("2026-11-18T12:00:00.000Z"), now)).toBe(
      true,
    );
  });

  it("is false for yesterday and the day after tomorrow", () => {
    expect(isTodayOrTomorrow(new Date("2026-11-16T12:00:00.000Z"), now)).toBe(
      false,
    );
    expect(isTodayOrTomorrow(new Date("2026-11-19T12:00:00.000Z"), now)).toBe(
      false,
    );
  });
});

describe("formatSessionDateTime", () => {
  it("writes the Italian date and time in Rome", () => {
    const text = formatSessionDateTime(new Date("2026-11-17T09:30:00.000Z"));
    expect(text).toContain("martedì");
    expect(text).toContain("17");
    expect(text).toContain("novembre");
    expect(text).toContain("2026");
    expect(text).toContain("10:30");
  });
});

describe("buildSessionSummary", () => {
  it("lists title, date, duration, link and interviewers", () => {
    const summary = buildSessionSummary(base);
    expect(summary).toContain("Sessione: Fase tecnica");
    expect(summary).toContain("durata 60 min");
    expect(summary).toContain("Link: https://teams.microsoft.com/l/meetup-join/demo");
    expect(summary).toContain("- Marco Rossi");
  });

  it("marks a cancelled session", () => {
    const summary = buildSessionSummary({ ...base, status: "cancelled" });
    expect(summary.startsWith("ANNULLATA — Sessione: Fase tecnica")).toBe(true);
  });

  it("omits the link and the interviewers when absent", () => {
    const summary = buildSessionSummary({
      ...base,
      meetingUrl: null,
      interviewers: [],
    });
    expect(summary).not.toContain("Link:");
    expect(summary).not.toContain("Intervistatori:");
  });
});

describe("sessionIcsFileName", () => {
  it("names the file after the phase", () => {
    expect(sessionIcsFileName("Fase tecnica")).toBe("sessione-Fase tecnica.ics");
  });
});

describe("buildSessionIcs", () => {
  const now = new Date("2026-11-01T08:00:00.000Z");

  it("builds a published calendar with one confirmed event", () => {
    const ics = buildSessionIcs(base, now);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("PRODID:-//dev-recruit//Sessioni//IT");
    expect(ics).toContain("METHOD:PUBLISH");
    expect(ics).toContain("BEGIN:VEVENT");
    expect(ics).toContain("UID:sess-1@dev-recruit");
    expect(ics).toContain("DTSTAMP:20261101T080000Z");
    expect(ics).toContain("DTSTART:20261117T093000Z");
    expect(ics).toContain("DTEND:20261117T103000Z");
    expect(ics).toContain("SEQUENCE:0");
    expect(ics).toContain("STATUS:CONFIRMED");
    expect(ics).toContain("LOCATION:https://teams.microsoft.com/l/meetup-join/demo");
    expect(ics).toContain("URL:https://teams.microsoft.com/l/meetup-join/demo");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("marks a cancelled event and keeps the sequence", () => {
    const ics = buildSessionIcs(
      { ...base, status: "cancelled", sequence: 2 },
      now,
    );
    expect(ics).toContain("STATUS:CANCELLED");
    expect(ics).toContain("SEQUENCE:2");
  });

  it("escapes text and folds long lines without breaking a character", () => {
    const ics = buildSessionIcs(
      {
        ...base,
        title: "Fase; tecnica, con una descrizione molto lunga ".repeat(3),
      },
      now,
    );
    expect(ics).toContain("SUMMARY:Sessione: Fase\\; tecnica\\, con");
    for (const line of ics.split("\r\n")) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
  });
});
