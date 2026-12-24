/**
 * Phase preparations
 *
 * Cached read of one phase preparation for the preparation page: the phase,
 * its items, its default interviewers and its exercise. Never reads candidate
 * data: the preparation is shared by every candidate of the phase.
 */

import { db } from "@/lib/db";
import type { PhaseType } from "@/lib/db-types";
import { entityTag } from "@/lib/utils/cache-utils";
import { cacheLife, cacheTag } from "next/cache";

export type PhasePreparationRow = {
  positionPhaseId: string;
  positionId: string;
  phaseName: string;
  phaseType: PhaseType;
  version: number;
  items: {
    id: string;
    kind: "checklist" | "question";
    origin: "manual" | "position";
    text: string;
    order: number;
  }[];
  interviewers: { userId: string; name: string }[];
  exercise: { id: string; title: string } | null;
};

/**
 * The preparation of a phase, or null when the phase does not exist. A phase
 * with no saved preparation comes back with version 0 and empty lists.
 */
export async function getPhasePreparation(
  positionPhaseId: string,
): Promise<PhasePreparationRow | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(entityTag.positionPhase(positionPhaseId));

  const phase = await db.orm.public.PositionPhase.where({ id: positionPhaseId })
    .select("id", "positionId", "name", "type")
    .include("preparation", (p) =>
      p
        .select("version")
        .include("items", (p) =>
          p
            .select("id", "kind", "origin", "text", "order")
            .orderBy((p) => p.order.asc()),
        )
        .include("interviewers", (p) =>
          p.select("userId").include("user", (u) => u.select("name")),
        ),
    )
    .include("exercises", (e) => e.select("id", "title").limit(1))
    .first();

  if (!phase) {
    return null;
  }

  cacheTag(entityTag.position(phase.positionId));

  const preparation = phase.preparation;
  const exercise = phase.exercises[0] ?? null;

  return {
    positionPhaseId: phase.id,
    positionId: phase.positionId,
    phaseName: phase.name,
    phaseType: phase.type,
    version: preparation?.version ?? 0,
    items: preparation?.items ?? [],
    interviewers: (preparation?.interviewers ?? []).map((entry) => ({
      userId: entry.userId,
      name: entry.user.name,
    })),
    exercise,
  };
}
