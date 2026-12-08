import type { PhaseType } from "@/lib/prisma/client";

/**
 * The single presentation module for path template phases: labels and select
 * options used by every component that shows a phase type.
 */

export const PHASE_TYPE_LABEL: Record<PhaseType, string> = {
  screening: "Conoscitivo",
  technical: "Tecnico",
  final: "Finale",
};

export const PHASE_TYPE_OPTIONS: { value: PhaseType; label: string }[] = [
  { value: "screening", label: PHASE_TYPE_LABEL.screening },
  { value: "technical", label: PHASE_TYPE_LABEL.technical },
  { value: "final", label: PHASE_TYPE_LABEL.final },
];

/** State of a phase without a checklist item or a default interviewer (warning tint) */
export const UNPREPARED_PHASE_LABEL = "da preparare";

/** Labels of the link that opens the preparation of a phase. */
export const PHASE_PREPARATION_LINK = {
  prepare: "Prepara la fase",
  edit: "Modifica la preparazione",
} as const;
