/**
 * Next turn of an application detail (header, story): the detail mapped onto
 * the shared nextTurn rule.
 */

import type { ApplicationDetail, StoryPhase } from "@/lib/data/applications";
import { nextTurn, type NextTurn, type TurnSession } from "./next-turn";

/** A story session as the next turn reads it */
export function storyTurnSession(
  session: StoryPhase["sessions"][number],
): TurnSession {
  return {
    status: session.status,
    interviewers: session.interviewers.map((interviewer) => ({
      id: interviewer.userId,
      name: interviewer.name,
    })),
    submittedIds: session.feedbacks.map((feedback) => feedback.interviewerId),
  };
}

export function applicationTurn(detail: ApplicationDetail): NextTurn | null {
  const pending = detail.phases.find((phase) => phase.status !== "advanced");
  const current = pending ?? detail.phases.at(-1) ?? null;

  return nextTurn({
    stage: detail.stage,
    owner: { id: detail.position.ownerId, name: detail.position.ownerName },
    currentPhase: current
      ? {
          status: current.status,
          // Story sessions are oldest first; the turn reads most recent first
          sessions: [...current.sessions].reverse().map(storyTurnSession),
        }
      : null,
    finalPending:
      detail.stage === "in_phases" &&
      detail.phases.length > 0 &&
      pending === undefined &&
      detail.decision === null,
    hasPhases: detail.phases.length + detail.futurePhases.length > 0,
  });
}
