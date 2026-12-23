import { queuesForActor } from "@/lib/presentation/action-queues";
import { describe, expect, it } from "vitest";

describe("queuesForActor", () => {
  it("returns the three interviewer queues for interviewers with feedbackToWrite before upcomingSessions", () => {
    expect(
      queuesForActor("interviewer", {
        upcomingSessions: [],
        feedbackToWrite: [],
      }),
    ).toEqual(["phasesToPrepare", "feedbackToWrite", "upcomingSessions"]);
  });

  it("returns the five owner queues when the owner has no interviewing items", () => {
    expect(
      queuesForActor("owner", { upcomingSessions: [], feedbackToWrite: [] }),
    ).toEqual([
      "triage",
      "readyForDecision",
      "withoutSession",
      "phasesToPrepare",
      "finalDecisions",
    ]);
  });

  it("appends waitingForFeedback, feedbackToWrite and upcomingSessions for an owner when non-empty", () => {
    expect(
      queuesForActor("owner", {
        waitingForFeedback: [{ sessionId: "s-0" }],
        upcomingSessions: [{ sessionId: "s-1" }],
        feedbackToWrite: [{ sessionId: "s-2" }],
      }),
    ).toEqual([
      "triage",
      "readyForDecision",
      "withoutSession",
      "phasesToPrepare",
      "finalDecisions",
      "waitingForFeedback",
      "feedbackToWrite",
      "upcomingSessions",
    ]);
  });

  it("adds the follow-ups of an owner only when there are some", () => {
    expect(
      queuesForActor("owner", {
        candidatesToNotify: [{ applicationId: "a-1" }],
        resumesToReview: [{ applicationId: "a-2" }],
        upcomingSessions: [],
        feedbackToWrite: [],
      }).slice(5),
    ).toEqual(["candidatesToNotify", "resumesToReview"]);
  });

  it("never includes waitingForFeedback for interviewers", () => {
    expect(
      queuesForActor("interviewer", {
        waitingForFeedback: [{ sessionId: "s-0" }],
        upcomingSessions: [],
        feedbackToWrite: [],
      }),
    ).toEqual(["phasesToPrepare", "feedbackToWrite", "upcomingSessions"]);
  });
});
