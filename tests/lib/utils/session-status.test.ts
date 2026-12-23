import {
  allFeedbackSubmitted,
  canTransition,
  isSessionActive,
  isSessionOverdue,
  SESSION_TRANSITIONS,
} from "@/lib/utils/session-status";

describe("canTransition", () => {
  it("allows start only from scheduled", () => {
    expect(canTransition("scheduled", "start")).toBe(true);
    expect(canTransition("in_progress", "start")).toBe(false);
    expect(canTransition("completed", "start")).toBe(false);
  });

  it("allows complete only from in_progress", () => {
    expect(canTransition("in_progress", "complete")).toBe(true);
    expect(canTransition("scheduled", "complete")).toBe(false);
  });

  it("allows cancel, no_show and reschedule only from scheduled", () => {
    for (const transition of ["cancel", "no_show", "reschedule"] as const) {
      expect(canTransition("scheduled", transition)).toBe(true);
      expect(canTransition("in_progress", transition)).toBe(false);
      expect(canTransition("completed", transition)).toBe(false);
      expect(canTransition("cancelled", transition)).toBe(false);
      expect(canTransition("no_show", transition)).toBe(false);
    }
  });

  it("has one source for the allowed statuses", () => {
    expect(SESSION_TRANSITIONS.start).toEqual(["scheduled"]);
    expect(SESSION_TRANSITIONS.complete).toEqual(["in_progress"]);
  });
});

describe("allFeedbackSubmitted", () => {
  it("is true when every interviewer has a submitted feedback", () => {
    expect(
      allFeedbackSubmitted(["u1", "u2"], [
        { interviewerId: "u1", status: "submitted" },
        { interviewerId: "u2", status: "submitted" },
      ]),
    ).toBe(true);
  });

  it("is false when one feedback is still a draft", () => {
    expect(
      allFeedbackSubmitted(["u1", "u2"], [
        { interviewerId: "u1", status: "submitted" },
        { interviewerId: "u2", status: "draft" },
      ]),
    ).toBe(false);
  });

  it("is false when one interviewer has no feedback", () => {
    expect(
      allFeedbackSubmitted(["u1", "u2"], [
        { interviewerId: "u1", status: "submitted" },
      ]),
    ).toBe(false);
  });

  it("ignores feedbacks of users outside the panel", () => {
    expect(
      allFeedbackSubmitted(["u1"], [
        { interviewerId: "u9", status: "submitted" },
      ]),
    ).toBe(false);
  });
});

describe("isSessionActive", () => {
  it("is true for scheduled and in_progress only", () => {
    expect(isSessionActive("scheduled")).toBe(true);
    expect(isSessionActive("in_progress")).toBe(true);
    expect(isSessionActive("completed")).toBe(false);
    expect(isSessionActive("cancelled")).toBe(false);
    expect(isSessionActive("no_show")).toBe(false);
  });
});

describe("isSessionOverdue", () => {
  const planned = {
    status: "scheduled" as const,
    scheduledAt: new Date("2026-12-23T10:00:00Z"),
    durationMinutes: 30,
  };

  it("waits for the planned end", () => {
    expect(isSessionOverdue(planned, new Date("2026-12-23T10:30:00Z"))).toBe(false);
    expect(isSessionOverdue(planned, new Date("2026-12-23T10:31:00Z"))).toBe(true);
  });

  it("concerns only sessions nobody started", () => {
    const later = new Date("2026-12-24T10:00:00Z");
    for (const status of ["in_progress", "completed", "cancelled", "no_show"] as const) {
      expect(isSessionOverdue({ ...planned, status }, later)).toBe(false);
    }
  });
});
