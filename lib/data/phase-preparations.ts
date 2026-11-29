/**
 * Phase preparations
 *
 * Cached read of one phase preparation for the preparation page: the phase,
 * its items, its default interviewers and its exercise. Never reads candidate
 * data: the preparation is shared by every candidate of the phase.
 */

import prisma from "@/lib/prisma";
import type { PhaseType } from "@/lib/prisma/client";
import { CacheTags, entityTag } from "@/lib/utils/cache-utils";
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
  cacheTag(
    CacheTags.PHASE_PREPARATIONS,
    CacheTags.POSITION_PHASES,
    CacheTags.EXERCISES,
    CacheTags.USERS,
    entityTag.positionPhase(positionPhaseId),
  );

  const phase = await prisma.positionPhase.findUnique({
    where: { id: positionPhaseId },
    select: {
      id: true,
      positionId: true,
      name: true,
      type: true,
      preparation: {
        select: {
          version: true,
          items: {
            orderBy: { order: "asc" },
            select: {
              id: true,
              kind: true,
              origin: true,
              text: true,
              order: true,
            },
          },
          interviewers: {
            select: { userId: true, user: { select: { name: true } } },
          },
        },
      },
      exercises: { take: 1, select: { id: true, title: true } },
    },
  });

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
