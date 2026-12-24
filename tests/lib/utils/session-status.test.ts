import {
  allFeedbackSubmitted,
  isSessionOverdue,
} from "@/lib/utils/session-status";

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
