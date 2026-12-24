import prisma from "@/lib/prisma";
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

  const sessions = await prisma.phaseSession.findMany({
    where: {
      id: { not: sessionId },
      status: { in: [...ACTIVE_SESSION_STATUSES] },
      interviewers: { some: { userId: { in: interviewerIds } } },
      // A session that began earlier can still be running
      scheduledAt: {
        gt: new Date(start - MAX_SESSION_MINUTES * MINUTE),
        lt: new Date(end),
      },
    },
    orderBy: { scheduledAt: "asc" },
    select: {
      id: true,
      scheduledAt: true,
      durationMinutes: true,
      interviewers: {
        where: { userId: { in: interviewerIds } },
        select: { userId: true, user: { select: { name: true } } },
      },
    },
  });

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
