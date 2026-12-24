import type { SessionPreparationView } from "@/lib/data/sessions";
import type { ScheduleSessionInput } from "@/lib/schemas/session";

/** When a session takes place, where and with whom */
export type SessionWhen = Omit<ScheduleSessionInput, "applicationPhaseId">;

/** The session after a move: what the step leaves out stays as it is. */
export function rescheduledWhen(
  current: Pick<
    SessionPreparationView,
    "scheduledAt" | "durationMinutes" | "meetingUrl" | "interviewers"
  >,
  change: Partial<SessionWhen>,
): SessionWhen {
  return {
    scheduledAt: change.scheduledAt ?? current.scheduledAt.toISOString(),
    durationMinutes: change.durationMinutes ?? current.durationMinutes,
    interviewerIds:
      change.interviewerIds ??
      current.interviewers.map((person) => person.userId),
    // An empty link removes the current one
    meetingUrl: change.meetingUrl ?? current.meetingUrl ?? "",
  };
}
