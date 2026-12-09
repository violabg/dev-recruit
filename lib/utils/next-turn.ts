/**
 * Next turn of an application: who has to act now, and on what. It follows
 * the same rules as "Le mie azioni" and the phase status
 * (lib/services/application-phases refreshPhaseStatus): the responsible does
 * the triage, schedules a phase without a session, gives avanti/stop and the
 * final decision; the interviewers hold the session and send their feedback,
 * owed on every completed session of the phase until the phase is decided.
 * Pure: no database access.
 */

import type {
  ApplicationPhaseStatus,
  ApplicationStage,
  SessionStatus,
} from "@/lib/prisma/client";

export type TurnPerson = { id: string; name: string };

/** The sessions of the current phase, as the turn needs them */
export type TurnSession = {
  status: SessionStatus;
  interviewers: TurnPerson[];
  /** Interviewers who submitted their feedback */
  submittedIds: string[];
};

export type TurnInput = {
  stage: ApplicationStage;
  owner: TurnPerson;
  /** The first phase not advanced, or the last one; null before the phases */
  currentPhase: {
    status: ApplicationPhaseStatus;
    /** Most recent first */
    sessions: TurnSession[];
  } | null;
  /** Every phase advanced and no final decision yet */
  finalPending: boolean;
  /** The position has a path: without phases nobody can enter selection */
  hasPhases: boolean;
};

export type NextTurn = {
  people: TurnPerson[];
  /** What they have to do, lower case: "triage", "riscontro" … */
  action: string;
};

const ACTIVE: SessionStatus[] = ["scheduled", "in_progress"];

/** Interviewers of a completed session who have not sent their feedback */
export function missingFeedback(session: TurnSession): TurnPerson[] {
  const submitted = new Set(session.submittedIds);
  return session.interviewers.filter((person) => !submitted.has(person.id));
}

/** Interviewers who owe feedback on any completed session of the phase, once each */
export function phaseMissingFeedback(sessions: TurnSession[]): TurnPerson[] {
  const owed = new Map<string, TurnPerson>();
  for (const session of sessions) {
    if (session.status !== "completed") continue;
    for (const person of missingFeedback(session)) owed.set(person.id, person);
  }
  return [...owed.values()];
}

/** Who acts next on the application; null when it is closed. */
export function nextTurn(input: TurnInput): NextTurn | null {
  const owner = [input.owner];

  if (input.stage === "triage") {
    return {
      people: owner,
      action: input.hasPhases ? "triage" : "aggiungere le fasi",
    };
  }

  if (input.stage !== "in_phases") return null;

  if (input.finalPending) {
    return { people: owner, action: "decisione finale" };
  }

  const phase = input.currentPhase;
  if (!phase || phase.status === "stopped") return null;

  if (phase.status === "awaiting_decision") {
    return { people: owner, action: "avanti o stop" };
  }

  const active = phase.sessions.find((session) =>
    ACTIVE.includes(session.status),
  );

  if (active) {
    return { people: active.interviewers, action: "sessione" };
  }

  const missing = phaseMissingFeedback(phase.sessions);
  if (missing.length > 0) {
    return { people: missing, action: "riscontro" };
  }

  return { people: owner, action: "pianificare la sessione" };
}
