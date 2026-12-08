import { queuesForActor } from "@/lib/presentation/action-queues";
import { describe, expect, it } from "vitest";

describe("queuesForActor", () => {
  it("returns the three interviewer queues for interviewers", () => {
    expect(
      queuesForActor("interviewer", {
        upcomingSessions: [],
        feedbackToWrite: [],
      }),
    ).toEqual(["phasesToPrepare", "upcomingSessions", "feedbackToWrite"]);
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

  it("appends upcomingSessions and feedbackToWrite for an interviewing owner", () => {
    expect(
      queuesForActor("owner", {
        upcomingSessions: [{ sessionId: "s-1" }],
        feedbackToWrite: [{ sessionId: "s-2" }],
      }),
    ).toEqual([
      "triage",
      "readyForDecision",
      "withoutSession",
      "phasesToPrepare",
      "finalDecisions",
      "upcomingSessions",
      "feedbackToWrite",
    ]);
  });
});
