import type { EngagementType, WorkMode } from "@/lib/prisma/client";
import type {
  SessionFeedbackStatus,
  SessionStatus,
  ExerciseOutcome,
  AdvanceOpinion,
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

/** A planned session whose time went by: somebody has to say how it went */
export const OVERDUE_SESSION_PRESENTATION = {
  label: "Da chiudere",
  badge: "bg-warning/10 text-warning",
};

export const SESSION_FEEDBACK_STATUS_PRESENTATION: Record<
  SessionFeedbackStatus,
  { label: string; badge: string }
> = {
  draft: { label: "Bozza", badge: "bg-warning/10 text-warning" },
  submitted: { label: "Inviato", badge: "bg-success/10 text-success" },
};

/** The answers to "Andresti avanti con questa persona?" */
export const ADVANCE_OPINION_LABEL: Record<AdvanceOpinion, string> = {
  yes: "Sì",
  unsure: "Con dubbi",
  no: "No",
};

export const ADVANCE_OPINION_TINT: Record<AdvanceOpinion, string> = {
  yes: "bg-success/10 text-success",
  unsure: "bg-warning/10 text-warning",
  no: "bg-destructive/10 text-destructive",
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
  "manual" | "position" | "cv" | "resume_gap" | "live",
  string
> = {
  manual: "Manuale",
  live: "Aggiunta in sessione",
  position: "Dalla posizione",
  cv: "CV",
  resume_gap: "Lacuna CV",
};

export const WORK_MODE_LABEL: Record<WorkMode, string> = {
  onsite: "Sede",
  hybrid: "Ibrido",
  remote: "Remoto",
};

/** Titles of the item groups of a session: the page and the live mode read them here. */
export const SESSION_ITEM_GROUPS = {
  checklist: "Da verificare",
  questions: "Da chiedere",
} as const;

/** Group of the phase questions: the same for every candidate of the phase. */
export function phaseQuestionsLabel(phaseName: string): string {
  return `Per tutti i candidati di ${phaseName}`;
}

/** Group of the session's personalized questions. */
export function sessionQuestionsLabel(firstName: string): string {
  return `Solo per ${firstName}`;
}

export type SessionItemSource = "phase" | "session";
export type SessionItemKind = "checklist" | "question";

/**
 * Splits session items (feedback snapshot rows) into the phase checklist,
 * the phase questions and the session's own questions, keeping their order.
 * Every item lands in exactly one group.
 */
export function groupSessionItems<
  T extends { source: SessionItemSource; kind: SessionItemKind },
>(
  items: readonly T[],
): { checklist: T[]; phaseQuestions: T[]; sessionQuestions: T[] } {
  const checklist: T[] = [];
  const phaseQuestions: T[] = [];
  const sessionQuestions: T[] = [];
  for (const item of items) {
    if (item.source === "session") sessionQuestions.push(item);
    else if (item.kind === "checklist") checklist.push(item);
    else phaseQuestions.push(item);
  }
  return { checklist, phaseQuestions, sessionQuestions };
}

/**
 * Label of the expected compensation: a RAL for an internal position, a daily
 * rate for an external one.
 */
export function compensationLabel(engagementType: EngagementType): string {
  return engagementType === "external" ? "Tariffa giornaliera" : "RAL attesa";
}
