import { cacheLife, cacheTag } from "next/cache";
import prisma from "@/lib/prisma";
import { fullName } from "@/lib/presentation/person";
import { CLOSED_STAGES } from "@/lib/utils/application-stage";
import { CacheTags, entityTag } from "@/lib/utils/cache-utils";

/**
 * What an application leaves to do around its phases: tell the candidate how
 * it ended, and look at a CV that came with a new application.
 */

export type FollowUps = {
  /** Closed applications whose candidate was not told */
  candidatesToNotify: {
    applicationId: string;
    candidateName: string;
    positionTitle: string;
    closedAt: Date;
  }[];
  /** Candidates of open applications who sent a different CV */
  resumesToReview: {
    applicationId: string;
    candidateName: string;
    positionTitle: string;
    receivedAt: Date;
  }[];
};

/** The follow-ups of the positions of a responsible, oldest first. */
export async function getFollowUps(ownerId: string): Promise<FollowUps> {
  const select = {
    id: true,
    stageChangedAt: true,
    candidate: {
      select: {
        id: true,
        firstName: true,
        lastName: true,
        proposedResumeAt: true,
      },
    },
    position: { select: { title: true } },
  } as const;
  const [closed, proposed] = await Promise.all([
    prisma.application.findMany({
      where: {
        position: { ownerId },
        stage: { in: [...CLOSED_STAGES] },
        candidate: { doNotContact: false },
        OR: [
          { candidateNotifiedAt: null },
          // Closed again after the notice: the new outcome was not told
          {
            candidateNotifiedAt: {
              lt: prisma.application.fields.stageChangedAt,
            },
          },
        ],
      },
      orderBy: { stageChangedAt: "asc" },
      select,
    }),
    prisma.application.findMany({
      where: {
        position: { ownerId },
        stage: { notIn: [...CLOSED_STAGES] },
        candidate: { proposedResumeUrl: { not: null } },
      },
      orderBy: { createdAt: "asc" },
      select,
    }),
  ]);
  const toRow = (row: (typeof closed)[number]) => ({
    applicationId: row.id,
    candidateName: fullName(row.candidate),
    positionTitle: row.position.title,
  });

  // One CV per person, however many of their applications are open
  const seen = new Set<string>();
  return {
    candidatesToNotify: closed.map((row) => ({
      ...toRow(row),
      closedAt: row.stageChangedAt,
    })),
    resumesToReview: proposed.flatMap((row) => {
      if (seen.has(row.candidate.id) || !row.candidate.proposedResumeAt) return [];
      seen.add(row.candidate.id);
      return [{ ...toRow(row), receivedAt: row.candidate.proposedResumeAt }];
    }),
  };
}

/** When the candidate was told how the application ended; null: not since it closed. */
export async function getCandidateNotifiedAt(
  applicationId: string,
  candidateId: string,
): Promise<Date | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.CANDIDATES, entityTag.candidate(candidateId));

  const row = await prisma.application.findUnique({
    where: { id: applicationId },
    select: { candidateNotifiedAt: true, stageChangedAt: true },
  });
  const notifiedAt = row?.candidateNotifiedAt ?? null;
  return notifiedAt && row && notifiedAt >= row.stageChangedAt ? notifiedAt : null;
}

export type ProposedResume = { url: string; receivedAt: Date };

/** The CV a known candidate sent with a new application, waiting for a choice. */
export async function getProposedResume(
  candidateId: string,
): Promise<ProposedResume | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.CANDIDATES, entityTag.candidate(candidateId));

  const row = await prisma.candidate.findUnique({
    where: { id: candidateId },
    select: { proposedResumeUrl: true, proposedResumeAt: true },
  });
  return row?.proposedResumeUrl && row.proposedResumeAt
    ? { url: row.proposedResumeUrl, receivedAt: row.proposedResumeAt }
    : null;
}
