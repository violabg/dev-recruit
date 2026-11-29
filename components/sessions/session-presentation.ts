import type { EngagementType, WorkMode } from "@/lib/prisma/client";
import type {
  SessionFeedbackStatus,
  SessionStatus,
  ExerciseOutcome,
} from "@/lib/schemas";

/**
 * Italian labels and tints of sessions, feedbacks, exercise outcomes,
 * preparation items and practical information, in one place. Only project
 * colour tokens.
 */

export const SESSION_STATUS_PRESENTATION: Record<
  SessionStatus,
  { label: string; badge: string; dot: string }
> = {
  scheduled: {
    label: "Pianificata",
    badge: "bg-stage-pending/10 text-stage-pending",
    dot: "bg-stage-pending",
  },
  in_progress: {
    label: "In corso",
    badge: "bg-stage-progress/10 text-stage-progress",
    dot: "bg-stage-progress",
  },
  completed: {
    label: "Conclusa",
    badge: "bg-stage-done/10 text-stage-done",
    dot: "bg-stage-done",
  },
  cancelled: {
    label: "Annullata",
    badge: "bg-stage-cancelled/10 text-stage-cancelled",
    dot: "bg-stage-cancelled",
  },
  no_show: {
    label: "Non presentata",
    badge: "bg-stage-expired/10 text-stage-expired",
    dot: "bg-stage-expired",
  },
};

export const SESSION_FEEDBACK_STATUS_PRESENTATION: Record<
  SessionFeedbackStatus,
  { label: string; badge: string }
> = {
  draft: { label: "Bozza", badge: "bg-warning/10 text-warning" },
  submitted: { label: "Inviato", badge: "bg-success/10 text-success" },
};

export const EXERCISE_OUTCOME_LABEL: Record<ExerciseOutcome, string> = {
  positive: "Positivo",
  partial: "Parziale",
  negative: "Negativo",
  not_taken: "Non svolto",
};

export const EXERCISE_OUTCOME_TINT: Record<ExerciseOutcome, string> = {
  positive: "bg-success/10 text-success",
  partial: "bg-warning/10 text-warning",
  negative: "bg-destructive/10 text-destructive",
  not_taken: "bg-muted text-muted-foreground",
};

export const PREPARATION_ITEM_ORIGIN_LABEL: Record<
  "manual" | "position" | "cv" | "resume_gap",
  string
> = {
  manual: "Manuale",
  position: "Dalla posizione",
  cv: "CV",
  resume_gap: "Lacuna CV",
};

export const WORK_MODE_LABEL: Record<WorkMode, string> = {
  onsite: "Sede",
  hybrid: "Ibrido",
  remote: "Remoto",
};

/**
 * Label of the expected compensation: a RAL for an internal position, a daily
 * rate for an external one.
 */
export function compensationLabel(engagementType: EngagementType): string {
  return engagementType === "external" ? "Tariffa giornaliera" : "RAL attesa";
}
