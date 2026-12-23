import { formatDayMonth } from "@/lib/utils/dates";
import { phaseProgressLabel } from "@/lib/presentation/application-phase";
import { DECISION_OUTCOME_LABEL } from "@/lib/presentation/decision";
import { SESSION_STATUS_PRESENTATION } from "@/lib/presentation/session";
import type { ApplicationDetail } from "@/lib/data/applications";

/**
 * Vertical story of an application: triage, one stop per phase of the path,
 * then the final decision. Pure: no clock read (the caller passes `now`), no
 * local state → label map (the labels come from the presentation modules).
 */

export type StoryStopKind = "triage" | "phase" | "decision";
export type StoryStopState = "done" | "current" | "future";

export type StoryStop = {
  key: string;
  kind: StoryStopKind;
  state: StoryStopState;
  title: string;
  summary: string;
  unlockCondition?: string;
  applicationPhaseId?: string;
  positionPhaseId?: string;
};

const dateLabel = formatDayMonth;

const PHASE_UNLOCK = "Si sblocca con Avanti sulla fase precedente";
const DECISION_UNLOCK = "Si sblocca con Avanti sull'ultima fase";

function triageStop(detail: ApplicationDetail): StoryStop {
  const done = detail.stage !== "triage";
  const summary = !done
    ? "Scegli se portarla in selezione o scartarla."
    : detail.triage.reason
      ? `Non prosegue · ${detail.triage.reason}`
      : "In selezione";

  return {
    key: "triage",
    kind: "triage",
    state: done ? "done" : "current",
    title: "Triage",
    summary,
  };
}

/**
 * Whether an application is ready for the final decision: no decision yet,
 * still in phases, no unreached phases left, and the last phase is advanced.
 * Shared by getFinalDecisionPage, DecisionStopBody and buildApplicationStory.
 */
export function canRecordFinalDecision(
  detail: Pick<ApplicationDetail, "decision" | "stage" | "futurePhases" | "phases">,
): boolean {
  const lastPhase = detail.phases[detail.phases.length - 1];
  return (
    detail.decision === null &&
    detail.stage === "in_phases" &&
    detail.futurePhases.length === 0 &&
    lastPhase?.status === "advanced"
  );
}

function phaseStop(
  phase: ApplicationDetail["phases"][number],
  now: Date,
): StoryStop {
  const done = phase.status === "advanced" || phase.status === "stopped";
  const nextSession = phase.sessions.find(
    (session) => session.status === "scheduled" || session.status === "in_progress",
  );
  const awaitingFeedback = phase.status === "session_planned" && !nextSession;
  const label = phaseProgressLabel(phase.status, awaitingFeedback);

  let summary = label;
  if (phase.status === "stopped" && phase.reason) {
    summary = `Stop · ${phase.reason}`;
  } else if (phase.status === "advanced") {
    summary = "Avanti";
  } else if (nextSession) {
    summary = `${SESSION_STATUS_PRESENTATION[nextSession.status].label} · ${dateLabel(nextSession.scheduledAt)}`;
  } else if (phase.status === "awaiting_decision") {
    summary = "In attesa · tutti i riscontri inviati";
  }

  void now;

  return {
    key: `phase-${phase.applicationPhaseId}`,
    kind: "phase",
    state: done ? "done" : "current",
    title: phase.name,
    summary,
    applicationPhaseId: phase.applicationPhaseId,
    positionPhaseId: phase.positionPhaseId,
  };
}

function futurePhaseStop(
  phase: ApplicationDetail["futurePhases"][number],
): StoryStop {
  return {
    key: `phase-${phase.positionPhaseId}`,
    kind: "phase",
    state: "future",
    title: phase.name,
    summary: "Da raggiungere",
    unlockCondition: PHASE_UNLOCK,
    positionPhaseId: phase.positionPhaseId,
  };
}

function decisionStop(
  detail: ApplicationDetail,
  canDecide: boolean,
): StoryStop {
  if (detail.decision) {
    return {
      key: "decision",
      kind: "decision",
      state: "done",
      title: "Decisione",
      summary: `${DECISION_OUTCOME_LABEL[detail.decision.outcome]} · ${
        detail.decision.decidedAt
          ? dateLabel(detail.decision.decidedAt)
          : ""
      }`.trim(),
    };
  }

  if (canDecide) {
    return {
      key: "decision",
      kind: "decision",
      state: "current",
      title: "Decisione",
      summary: "Tutte le fasi sono concluse: registra l'esito.",
    };
  }

  return {
    key: "decision",
    kind: "decision",
    state: "future",
    title: "Decisione",
    summary: "L'esito finale",
    unlockCondition: DECISION_UNLOCK,
  };
}

/**
 * The ordered stops of an application. Done stops are a line to open, the
 * current stop is open, a future stop is dashed with its unlock condition.
 */
export function buildApplicationStory(
  detail: ApplicationDetail,
  now: Date,
): StoryStop[] {
  return [
    triageStop(detail),
    ...detail.phases.map((phase) => phaseStop(phase, now)),
    ...detail.futurePhases.map(futurePhaseStop),
    decisionStop(detail, canRecordFinalDecision(detail)),
  ];
}

/**
 * Stop keys a `?tab=` value opens: an exact stop key, or the legacy names
 * `triage` and `decisione`.
 */
export function resolveOpenStops(
  rawTab: string | undefined,
  stops: StoryStop[],
): string[] {
  if (!rawTab) return [];
  if (rawTab === "decisione") return ["decision"];
  const match = stops.find((stop) => stop.key === rawTab);
  return match ? [match.key] : [];
}
