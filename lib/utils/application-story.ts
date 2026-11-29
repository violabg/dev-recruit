import { APPLICATION_PHASE_STATUS_PRESENTATION } from "@/components/applications/application-phase-presentation";
import { DECISION_OUTCOME_LABEL } from "@/components/applications/decision/decision-presentation";
import { SESSION_STATUS_PRESENTATION } from "@/components/sessions/session-presentation";
import type { ApplicationDetail } from "@/lib/data/applications";
import { format } from "date-fns";
import { it } from "date-fns/locale";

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

const dateLabel = (date: Date) =>
  format(date, "d MMM", { locale: it });

const PHASE_UNLOCK = "Si sblocca con Avanti sulla fase precedente";
const DECISION_UNLOCK = "Si sblocca con Avanti sull'ultima fase";

function triageStop(detail: ApplicationDetail): StoryStop {
  const done = detail.stage !== "triage";
  const summary = !done
    ? "Scegli in selezione o scartato."
    : detail.triage.reason
      ? `Scartato · ${detail.triage.reason}`
      : "In selezione";

  return {
    key: "triage",
    kind: "triage",
    state: done ? "done" : "current",
    title: "Triage",
    summary,
  };
}

function phaseStop(
  phase: ApplicationDetail["phases"][number],
  now: Date,
): StoryStop {
  const done = phase.status === "advanced" || phase.status === "stopped";
  const label = APPLICATION_PHASE_STATUS_PRESENTATION[phase.status].label;
  const nextSession = phase.sessions.find(
    (session) => session.status === "scheduled" || session.status === "in_progress",
  );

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
  lastAdvanced: boolean,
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

  if (lastAdvanced && detail.stage === "in_phases") {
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
  const lastPhase = detail.phases[detail.phases.length - 1];
  const lastAdvanced =
    detail.futurePhases.length === 0 && lastPhase?.status === "advanced";

  return [
    triageStop(detail),
    ...detail.phases.map((phase) => phaseStop(phase, now)),
    ...detail.futurePhases.map(futurePhaseStop),
    decisionStop(detail, lastAdvanced),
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
