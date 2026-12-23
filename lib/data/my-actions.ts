import {
  getActionCenterForUser,
  type ActionCenterForUser,
} from "@/lib/data/applications";
import { getCorrectionNotices, type CorrectionNotice } from "@/lib/data/history";
import { getFollowUps, type FollowUps } from "@/lib/data/follow-ups";
import { getAgendaSessions, type AgendaSession } from "@/lib/data/sessions";
import type { ActorType } from "@/lib/prisma/client";
import { CacheTags } from "@/lib/utils/cache-utils";
import { cacheTag } from "next/cache";

/**
 * What waits for one person, as their pages show it. Every read is
 * `"use cache: private"`: nothing is kept on the server, and the rendered
 * page stays in the browser of that person for a few minutes, so a link to it
 * opens at once. The viewer comes from `requireViewer()`.
 */

type Viewer = { id: string; actor: ActorType };

/** The queues of the viewer. */
export async function getMyActionCenter({
  id,
  actor,
}: Viewer): Promise<ActionCenterForUser> {
  "use cache: private";
  return getActionCenterForUser({ id, actor });
}

/** What is left around the viewer's applications; an interviewer has none. */
export async function getMyFollowUps({
  id,
  actor,
}: Viewer): Promise<Partial<FollowUps>> {
  "use cache: private";
  return actor === "interviewer" ? {} : getFollowUps(id);
}

/** The corrections of an administrator the viewer has not seen yet. */
export async function getMyCorrectionNotices(
  viewerId: string,
): Promise<CorrectionNotice[]> {
  "use cache: private";
  cacheTag(CacheTags.CORRECTIONS);
  return getCorrectionNotices(viewerId);
}

/** The sessions of the agenda and the time they were read, for "oggi". */
export async function getAgendaNow(): Promise<{
  now: Date;
  sessions: AgendaSession[];
}> {
  "use cache: private";
  return { now: new Date(), sessions: await getAgendaSessions() };
}
