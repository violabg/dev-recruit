/**
 * Position phases
 *
 * Cached reads of the phases of a position and of the phases still to
 * prepare. `isPrepared` follows `isPhasePrepared`: at least one checklist
 * item and one default interviewer. The row also carries the summary the
 * Percorso tab shows.
 */

import { isPhasePrepared } from "@/lib/utils/phase-readiness";
import prisma from "@/lib/prisma";
import type { PhaseType } from "@/lib/prisma/client";
import { CacheTags, entityTag } from "@/lib/utils/cache-utils";
import { cacheLife, cacheTag } from "next/cache";

export type PositionPhaseRow = {
  id: string;
  positionId: string;
  name: string;
  type: PhaseType;
  order: number;
  isPrepared: boolean;
  checklistCount: number;
  questionCount: number;
  interviewerNames: string[];
  hasTest: boolean;
};

const phaseSelect = {
  id: true,
  positionId: true,
  name: true,
  type: true,
  order: true,
  preparation: {
    select: {
      items: { select: { kind: true } },
      interviewers: { select: { user: { select: { name: true } } } },
    },
  },
  _count: { select: { quizzes: true } },
} as const;

/**
 * The phases of a position, ordered by order, each with its prepared state.
 * Tagged positions and preparations: a phase change, a preparation save and a
 * test save all invalidate it.
 */
export async function getPositionPhases(
  positionId: string,
): Promise<PositionPhaseRow[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(
    CacheTags.POSITION_PHASES,
    CacheTags.PHASE_PREPARATIONS,
    CacheTags.POSITIONS,
    entityTag.position(positionId),
  );

  const phases = await prisma.positionPhase.findMany({
    where: { positionId },
    orderBy: { order: "asc" },
    select: phaseSelect,
  });

  return phases.map((phase) => ({
    id: phase.id,
    positionId: phase.positionId,
    name: phase.name,
    type: phase.type,
    order: phase.order,
    ...phaseSummary(phase),
  }));
}

function phaseSummary(phase: {
  preparation: {
    items: { kind: string }[];
    interviewers: { user: { name: string } }[];
  } | null;
  _count: { quizzes: number };
}) {
  const items = phase.preparation?.items ?? [];
  const interviewerNames =
    phase.preparation?.interviewers.map((entry) => entry.user.name) ?? [];
  const checklistCount = items.filter((item) => item.kind === "checklist").length;

  return {
    isPrepared: isPhasePrepared({
      _count: { items: checklistCount, interviewers: interviewerNames.length },
    }),
    checklistCount,
    questionCount: items.filter((item) => item.kind === "question").length,
    interviewerNames,
    hasTest: phase._count.quizzes > 0,
  };
}


