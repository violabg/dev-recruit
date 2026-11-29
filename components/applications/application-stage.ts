import type { ApplicationStage } from "@/lib/schemas";

type ApplicationStagePresentation = {
  /** Italian label shown to the recruiter */
  label: string;
  /** Tint classes for a badge, built on the `stage-*` tokens */
  badge: string;
  /** Solid fill for a dot or a stepper step */
  dot: string;
};

/**
 * Label and tint of every application stage. The single presentation map of
 * application stages, separate from the exercise attempt one: change a stage colour
 * only here.
 */
export const APPLICATION_STAGE_PRESENTATION: Record<
  ApplicationStage,
  ApplicationStagePresentation
> = {
  triage: {
    label: "Triage",
    badge: "bg-stage-pending/10 text-stage-pending",
    dot: "bg-stage-pending",
  },
  in_phases: {
    label: "In fase",
    badge: "bg-stage-progress/10 text-stage-progress",
    dot: "bg-stage-progress",
  },
  hired: {
    label: "Assunto",
    badge: "bg-stage-done/10 text-stage-done",
    dot: "bg-stage-done",
  },
  engaged: {
    label: "Ingaggiato",
    badge: "bg-stage-done/10 text-stage-done",
    dot: "bg-stage-done",
  },
  rejected: {
    label: "Scartato",
    badge: "bg-stage-cancelled/10 text-stage-cancelled",
    dot: "bg-stage-cancelled",
  },
};

export function getApplicationStagePresentation(
  stage: string,
): ApplicationStagePresentation {
  return (
    APPLICATION_STAGE_PRESENTATION[stage as ApplicationStage] ?? {
      label: stage,
      badge: "bg-muted text-muted-foreground",
      dot: "bg-muted-foreground",
    }
  );
}

/** Title of the last column of the position board */
export const BOARD_CLOSED_LABEL = "Chiuse";

/** Marker of a card that waits for the current actor */
export const WAITING_FOR_YOU_LABEL = "Tocca a te";

/** Alias of the waiting marker used by the board */
export const TOCCA_A_TE_LABEL = WAITING_FOR_YOU_LABEL;
