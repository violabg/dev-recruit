import { and } from "@prisma/orm-postgres/orm-client";
import { db } from "@/lib/db";
import type { InterviewerOverlapsInput } from "@/lib/schemas/session";
import { ACTIVE_SESSION_STATUSES, MAX_SESSION_MINUTES } from "@/lib/schemas/session";

const MINUTE = 60_000;

export type InterviewerOverlap = {
  /** Unique per interviewer and session */
  key: string;
  sessionId: string;
  name: string;
  scheduledAt: Date;
  endsAt: Date;
};

/**
 * The other active sessions of the given interviewers that overlap a planned
 * time. Only who and when: the candidate of those sessions may be none of the
 * reader's business.
 */
export async function findInterviewerOverlaps({
  scheduledAt,
  durationMinutes,
  interviewerIds,
  sessionId,
}: InterviewerOverlapsInput): Promise<InterviewerOverlap[]> {
  const start = new Date(scheduledAt).getTime();
  const end = start + durationMinutes * MINUTE;

  const sessions = await db.orm.public.PhaseSession.with(
    (q) => sessionId && q.where((s) => s.id.neq(sessionId)),
  )
    .where((s) => s.status.in([...ACTIVE_SESSION_STATUSES]))
    .where((s) => s.interviewers.some((s) => s.userId.in(interviewerIds)))
    // A session that began earlier can still be running
    .where((s) =>
      and(
        s.scheduledAt.gt(new Date(start - MAX_SESSION_MINUTES * MINUTE)),
        s.scheduledAt.lt(new Date(end)),
      ),
    )
    .select("id", "scheduledAt", "durationMinutes")
    .include("interviewers", (s) =>
      s
        .where((s) => s.userId.in(interviewerIds))
        .select("userId")
        .include("user", (u) => u.select("name")),
    )
    .orderBy((s) => s.scheduledAt.asc())
    .all();

  return sessions.flatMap((session) => {
    const endsAt = new Date(
      session.scheduledAt.getTime() + session.durationMinutes * MINUTE,
    );
    if (endsAt.getTime() <= start) return [];
    return session.interviewers.map(({ userId, user }) => ({
      key: `${session.id}-${userId}`,
      sessionId: session.id,
      name: user.name,
      scheduledAt: session.scheduledAt,
      endsAt,
    }));
  });
}
