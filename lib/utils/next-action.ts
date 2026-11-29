import type { ApplicationDetail } from "@/lib/data/applications";

/**
 * Next action of an application. Pure function: the facts of the story decide
 * the single next step and where it happens.
 */

export type NextActionKind =
  | "triage"
  | "prepare_phase"
  | "schedule_session"
  | "wait_session"
  | "wait_feedback"
  | "advance_or_stop"
  | "final_decision"
  | "closed";

export type NextAction = {
  kind: NextActionKind;
  label: string;
  href?: string;
  applicationPhaseId?: string;
};

export function getNextAction(detail: ApplicationDetail): NextAction {
  if (detail.decision || detail.stage === "rejected") {
    return { kind: "closed", label: "Candidatura chiusa" };
  }

  if (detail.stage === "triage") {
    return {
      kind: "triage",
      label: "Fai il triage",
      href: `/dashboard/applications/${detail.id}`,
    };
  }

  const current = [...detail.phases]
    .reverse()
    .find((phase) => phase.status !== "advanced");

  if (!current) {
    return {
      kind: "final_decision",
      label: "Registra la decisione finale",
      href: `/dashboard/applications/${detail.id}/decision`,
    };
  }

  if (!current.isPrepared) {
    return {
      kind: "prepare_phase",
      label: "Prepara la fase",
      href: `/dashboard/positions/${detail.position.id}/phases/${current.positionPhaseId}`,
      applicationPhaseId: current.applicationPhaseId,
    };
  }

  if (current.status === "awaiting_decision") {
    return {
      kind: "advance_or_stop",
      label: "Avanti o stop",
      applicationPhaseId: current.applicationPhaseId,
    };
  }

  const active = current.sessions.find(
    (session) => session.status === "scheduled" || session.status === "in_progress",
  );

  if (active) {
    return {
      kind: "wait_session",
      label:
        active.status === "in_progress"
          ? "Sessione in corso"
          : "Sessione pianificata",
      href: `/dashboard/sessions/${active.id}`,
      applicationPhaseId: current.applicationPhaseId,
    };
  }

  if (current.status === "session_planned") {
    return {
      kind: "wait_feedback",
      label: "Attendi i riscontri",
      applicationPhaseId: current.applicationPhaseId,
    };
  }

  return {
    kind: "schedule_session",
    label: "Pianifica la sessione",
    href: `/dashboard/applications/${detail.id}/sessions/new?phase=${current.applicationPhaseId}`,
    applicationPhaseId: current.applicationPhaseId,
  };
}
