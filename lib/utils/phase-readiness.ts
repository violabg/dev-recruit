/**
 * Phase readiness
 *
 * A phase is prepared when its saved preparation has at least one checklist
 * item and at least one default interviewer. Questions and the exercise are
 * optional.
 */

/** How many checklist items and default interviewers a preparation has */
export type PreparationReadiness =
  { items: number; interviewers: number } | null | undefined;

export function isPhasePrepared(preparation: PreparationReadiness): boolean {
  return (preparation?.items ?? 0) > 0 && (preparation?.interviewers ?? 0) > 0;
}
