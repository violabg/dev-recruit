import type { SessionFeedbackStatus, SessionStatus } from "@/lib/schemas";

/**
 * Session rules. Pure functions: no Next.js, no Prisma, no clock.
 */

/** Statuses from which each transition is allowed: the single source */
export const SESSION_TRANSITIONS: Record<
  "start" | "complete" | "cancel" | "no_show" | "reschedule",
  readonly SessionStatus[]
> = {
  start: ["scheduled"],
  complete: ["in_progress"],
  cancel: ["scheduled"],
  no_show: ["scheduled"],
  reschedule: ["scheduled"],
};

export function canTransition(
  status: SessionStatus,
  transition: keyof typeof SESSION_TRANSITIONS,
): boolean {
  return SESSION_TRANSITIONS[transition].includes(status);
}

/** true when every interviewer of the panel has submitted their feedback */
export function allFeedbackSubmitted(
  interviewerIds: string[],
  feedbacks: { interviewerId: string; status: SessionFeedbackStatus }[],
): boolean {
  const submitted = new Set(
    feedbacks
      .filter((feedback) => feedback.status === "submitted")
      .map((feedback) => feedback.interviewerId),
  );
  return interviewerIds.every((id) => submitted.has(id));
}

/** A session is active while scheduled or in progress */
export function isSessionActive(status: SessionStatus): boolean {
  return status === "scheduled" || status === "in_progress";
}

/** A planned session whose time went by without anybody starting it. */
export function isSessionOverdue(
  session: { status: SessionStatus; scheduledAt: Date; durationMinutes: number },
  now: Date,
): boolean {
  return (
    session.status === "scheduled" &&
    session.scheduledAt.getTime() + session.durationMinutes * 60_000 <
      now.getTime()
  );
}
