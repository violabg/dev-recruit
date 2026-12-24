import { cacheLife, cacheTag } from "next/cache";
import { or } from "@prisma/orm-postgres/orm-client";
import { db } from "@/lib/db";
import { fullName } from "@/lib/presentation/person";
import { CLOSED_STAGES } from "@/lib/utils/application-stage";
import { CacheTags, entityTag } from "@/lib/utils/cache-utils";

/**
 * What an application leaves to do around its phases: tell the candidate how
 * it ended, and look at a CV that came with a new application.
 */

/** A closed application whose candidate was not told how it ended */
type CandidateToNotify = {
  applicationId: string;
  candidateName: string;
  positionTitle: string;
  closedAt: Date;
};

/** An open application whose candidate sent a different CV */
type ResumeToReview = {
  applicationId: string;
  candidateName: string;
  positionTitle: string;
  receivedAt: Date;
};

export type FollowUps = {
  candidatesToNotify: CandidateToNotify[];
  resumesToReview: ResumeToReview[];
};

/** The follow-ups of the positions of a responsible, oldest first. */
export async function getFollowUps(ownerId: string): Promise<FollowUps> {
  const [candidatesToNotify, resumesToReview] = await Promise.all([
    getCandidatesToNotify(ownerId),
    getResumesToReview(ownerId),
  ]);
  return { candidatesToNotify, resumesToReview };
}

/**
 * The closed applications of a responsible whose candidate still has to hear
 * the outcome: never told, or closed again after the notice. Who asked not to
 * be contacted is left out.
 */
export async function getCandidatesToNotify(
  ownerId: string,
): Promise<CandidateToNotify[]> {
  const rows = await db.orm.public.Application.where((a) =>
    a.position.some({ ownerId }),
  )
    .where((a) => a.stage.in([...CLOSED_STAGES]))
    .where((a) => a.candidate.some({ doNotContact: false }))
    .where((a) =>
      or(
        a.candidateNotifiedAt.isNull(),
        a.candidateNotifiedAt.lt(a.stageChangedAt),
      ),
    )
    .select("id", "stageChangedAt")
    .include("candidate", (c) => c.select("firstName", "lastName"))
    .include("position", (p) => p.select("title"))
    .orderBy((a) => a.stageChangedAt.asc())
    .all();
  return rows.map((row) => ({
    applicationId: row.id,
    candidateName: fullName(row.candidate),
    positionTitle: row.position.title,
    closedAt: row.stageChangedAt,
  }));
}

/** One CV per person, however many of their applications are open */
async function getResumesToReview(ownerId: string): Promise<ResumeToReview[]> {
  const rows = await db.orm.public.Application.where((a) =>
    a.position.some({ ownerId }),
  )
    .where((a) => a.stage.notIn([...CLOSED_STAGES]))
    .where((a) => a.candidate.some((c) => c.proposedResumeUrl.isNotNull()))
    .select("id")
    .include("candidate", (c) =>
      c.select("id", "firstName", "lastName", "proposedResumeAt"),
    )
    .include("position", (p) => p.select("title"))
    .orderBy((a) => a.createdAt.asc())
    .all();
  const seen = new Set<string>();
  return rows.flatMap(({ id, candidate, position }) => {
    if (seen.has(candidate.id) || !candidate.proposedResumeAt) return [];
    seen.add(candidate.id);
    return [
      {
        applicationId: id,
        candidateName: fullName(candidate),
        positionTitle: position.title,
        receivedAt: candidate.proposedResumeAt,
      },
    ];
  });
}

/** When the candidate was told how the application ended; null: not since it closed. */
export async function getCandidateNotifiedAt(
  applicationId: string,
  candidateId: string,
): Promise<Date | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.CANDIDATES, entityTag.candidate(candidateId));

  const row = await db.orm.public.Application.where({ id: applicationId })
    .select("candidateNotifiedAt", "stageChangedAt")
    .first();
  if (!row?.candidateNotifiedAt) return null;
  return row.candidateNotifiedAt >= row.stageChangedAt ? row.candidateNotifiedAt : null;
}

export type ProposedResume = { url: string; receivedAt: Date };

/** The CV a known candidate sent with a new application, waiting for a choice. */
export async function getProposedResume(
  candidateId: string,
): Promise<ProposedResume | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.CANDIDATES, entityTag.candidate(candidateId));

  const row = await db.orm.public.Candidate.where({ id: candidateId })
    .select("proposedResumeUrl", "proposedResumeAt")
    .first();
  return row?.proposedResumeUrl && row.proposedResumeAt
    ? { url: row.proposedResumeUrl, receivedAt: row.proposedResumeAt }
    : null;
}
