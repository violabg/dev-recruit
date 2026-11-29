import type { ApplicationStage } from "@/lib/schemas";

/**
 * Application stage rules. Pure functions: no Next.js, no Prisma, no clock.
 * Every time-dependent rule takes `now` from the caller.
 */

/** Order of the path, from triage to the closed outcomes */
export const STAGE_ORDER: readonly ApplicationStage[] = [
  "triage",
  "in_phases",
  "hired",
  "engaged",
  "rejected",
];

export const CLOSED_STAGES: readonly ApplicationStage[] = [
  "hired",
  "engaged",
  "rejected",
];

const toTime = (value: Date | string) =>
  (typeof value === "string" ? new Date(value) : value).getTime();

/** Index in STAGE_ORDER */
export function stageRank(stage: ApplicationStage): number {
  return STAGE_ORDER.indexOf(stage);
}

export function isClosedStage(stage: ApplicationStage): boolean {
  return CLOSED_STAGES.includes(stage);
}

/**
 * The application shown for a candidate: the furthest one on the open path
 * (triage → in_phases; ties: the most recent stage change); when none is on
 * that path, the most recent hired or engaged one, then the most recent
 * rejected one.
 */
export function furthestApplication<
  T extends { stage: ApplicationStage; stageChangedAt: Date | string },
>(applications: readonly T[]): T | null {
  const mostRecent = (items: readonly T[]) =>
    items.reduce<T | null>(
      (best, item) =>
        !best || toTime(item.stageChangedAt) > toTime(best.stageChangedAt)
          ? item
          : best,
      null,
    );

  const onPath = applications.filter((a) => !isClosedStage(a.stage));
  if (onPath.length > 0) {
    return onPath.reduce((best, item) => {
      const diff = stageRank(item.stage) - stageRank(best.stage);
      if (diff > 0) return item;
      if (
        diff === 0 &&
        toTime(item.stageChangedAt) > toTime(best.stageChangedAt)
      ) {
        return item;
      }
      return best;
    });
  }

  const closed = applications.filter((a) => isClosedStage(a.stage));
  return (
    mostRecent(
      closed.filter((a) => a.stage === "hired" || a.stage === "engaged"),
    ) ?? mostRecent(closed.filter((a) => a.stage === "rejected"))
  );
}

/** A column of the position board: triage, one per phase, or the closed ones */
export type BoardColumnKey = "triage" | `phase:${string}` | "closed";

/**
 * Column of an application on the position board. Closed applications go to
 * the closed column; a triage application to triage; an application in phases
 * to its current phase (the last advanced phase while the final decision is
 * pending).
 */
export function boardColumnOf(card: {
  stage: ApplicationStage;
  currentPhase: { positionPhaseId: string } | null;
}): BoardColumnKey {
  if (isClosedStage(card.stage)) return "closed";
  if (card.stage === "triage" || !card.currentPhase) return "triage";
  return `phase:${card.currentPhase.positionPhaseId}`;
}
