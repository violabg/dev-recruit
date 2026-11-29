/**
 * Phase readiness
 *
 * A phase is prepared when its saved preparation has at least one checklist
 * item and at least one default interviewer. Questions and the exercise are
 * optional. Every read that shows "da preparare" selects the same counts.
 */

export const preparationReadinessSelect = {
  select: {
    _count: {
      select: {
        items: { where: { kind: "checklist" } },
        interviewers: true,
      },
    },
  },
} as const;

export type PreparationReadiness =
  | { _count: { items: number; interviewers: number } }
  | null
  | undefined;

export function isPhasePrepared(preparation: PreparationReadiness): boolean {
  return (
    (preparation?._count.items ?? 0) > 0 &&
    (preparation?._count.interviewers ?? 0) > 0
  );
}
