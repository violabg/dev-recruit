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
import type { PhaseType, PositionStatus } from "@/lib/prisma/client";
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
  hasExercise: boolean;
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
  _count: { select: { exercises: true } },
} as const;

/**
 * The phases of a position, ordered by order, each with its prepared state.
 * Tagged positions and preparations: a phase change, a preparation save and a
 * exercise save all invalidate it.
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
  _count: { exercises: number };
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
    hasExercise: phase._count.exercises > 0,
  };
}

export type PhaseWithoutExerciseOption = {
  id: string;
  name: string;
  type: PhaseType;
  positionId: string;
  positionTitle: string;
  positionStatus: PositionStatus;
  ownerId: string;
  interviewerIds: string[];
};

/**
 * Active (draft or open) position phases that do not have a practical exercise
 * yet. Used on the Exercises library page to jump straight into creating one.
 */
export async function getPhasesWithoutExercise(): Promise<
  PhaseWithoutExerciseOption[]
> {
  "use cache";
  cacheLife("minutes");
  cacheTag(
    CacheTags.POSITION_PHASES,
    CacheTags.PHASE_PREPARATIONS,
    CacheTags.POSITIONS,
    CacheTags.EXERCISES,
  );

  const phases = await prisma.positionPhase.findMany({
    where: {
      exercises: { none: {} },
      position: { status: { in: ["draft", "open"] } },
    },
    orderBy: [{ position: { createdAt: "desc" } }, { order: "asc" }],
    select: {
      id: true,
      name: true,
      type: true,
      positionId: true,
      position: {
        select: { title: true, status: true, ownerId: true },
      },
      preparation: {
        select: { interviewers: { select: { userId: true } } },
      },
    },
  });

  return phases.map((phase) => ({
    id: phase.id,
    name: phase.name,
    type: phase.type,
    positionId: phase.positionId,
    positionTitle: phase.position.title,
    positionStatus: phase.position.status,
    ownerId: phase.position.ownerId,
    interviewerIds:
      phase.preparation?.interviewers.map((entry) => entry.userId) ?? [],
  }));
}


