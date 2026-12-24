/**
 * Position phases
 *
 * Cached reads of the phases of a position and of the phases still to
 * prepare. `isPrepared` follows `isPhasePrepared`: at least one checklist
 * item and one default interviewer. The row also carries the summary the
 * Percorso tab shows.
 */

import { isPhasePrepared } from "@/lib/utils/phase-readiness";
import { db } from "@/lib/db";
import type { PhaseType, PositionStatus } from "@/lib/db-types";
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

/**
 * The phases of a position, ordered by order, each with its prepared state.
 * A phase change, a preparation save and an exercise save all expire the
 * position tag.
 */
export async function getPositionPhases(
  positionId: string,
): Promise<PositionPhaseRow[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(entityTag.position(positionId));

  const phases = await db.orm.public.PositionPhase.where({ positionId })
    .select("id", "positionId", "name", "type", "order")
    .include("preparation", (p) =>
      p
        .select("id")
        .include("items", (i) => i.select("kind"))
        .include("interviewers", (i) =>
          i.select("id").include("user", (u) => u.select("name")),
        ),
    )
    .include("exercises", (e) => e.count())
    .orderBy((p) => p.order.asc())
    .all();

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
  exercises: number;
}) {
  const items = phase.preparation?.items ?? [];
  const interviewerNames =
    phase.preparation?.interviewers.map((entry) => entry.user.name) ?? [];
  const checklistCount = items.filter((item) => item.kind === "checklist").length;

  return {
    isPrepared: isPhasePrepared({
      items: checklistCount,
      interviewers: interviewerNames.length,
    }),
    checklistCount,
    questionCount: items.filter((item) => item.kind === "question").length,
    interviewerNames,
    hasExercise: phase.exercises > 0,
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

  const phases = await db.orm.public.PositionPhase.where((p) =>
    p.exercises.none(),
  )
    .where((p) => p.position.some((p) => p.status.in(["draft", "open"])))
    .select("id", "name", "type", "positionId")
    .include("position", (p) => p.select("title", "status", "ownerId"))
    .include("preparation", (p) =>
      p.select("id").include("interviewers", (p) => p.select("userId")),
    )
    .orderBy([(p) => p.position.createdAt.desc(), (p) => p.order.asc()])
    .all();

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


