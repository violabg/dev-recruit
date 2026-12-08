import type { ApplicationPhaseStatus, PhaseOutcome } from "@/lib/schemas";

/**
 * Italian labels and tints of the phase progress of an application, in one
 * place. Only project colour tokens.
 */

export const APPLICATION_PHASE_STATUS_PRESENTATION: Record<
  ApplicationPhaseStatus,
  { label: string; badge: string; dot: string }
> = {
  pending: {
    label: "Da pianificare",
    badge: "bg-stage-pending/10 text-stage-pending",
    dot: "bg-stage-pending",
  },
  session_planned: {
    label: "Sessione pianificata",
    badge: "bg-stage-progress/10 text-stage-progress",
    dot: "bg-stage-progress",
  },
  awaiting_decision: {
    label: "In attesa",
    badge: "bg-stage-progress/10 text-stage-progress",
    dot: "bg-stage-progress",
  },
  advanced: {
    label: "Avanti",
    badge: "bg-stage-done/10 text-stage-done",
    dot: "bg-stage-done",
  },
  stopped: {
    label: "Stop",
    badge: "bg-stage-cancelled/10 text-stage-cancelled",
    dot: "bg-stage-cancelled",
  },
};

export const PHASE_OUTCOME_LABEL: Record<PhaseOutcome, string> = {
  advance: "Avanti",
  stop: "Stop",
};

/** Label when a session ended but at least one interviewer has not sent feedback yet. */
export const AWAITING_FEEDBACK_LABEL = "In attesa dei riscontri";

/**
 * Display label of an application phase status. Distinguishes a completed
 * session still waiting for missing feedbacks from a scheduled/in-progress one
 * without adding another database enum value.
 */
export function phaseProgressLabel(
  status: ApplicationPhaseStatus,
  awaitingFeedback = false,
): string {
  if (status === "session_planned" && awaitingFeedback) {
    return AWAITING_FEEDBACK_LABEL;
  }
  return APPLICATION_PHASE_STATUS_PRESENTATION[status].label;
}
