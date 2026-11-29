/**
 * Structured payloads of the read tools, built from the data layer for the
 * token user's actor. They follow the MCP rules of the project:
 * - never a decision or a computed score (no final decision, no phase
 *   outcome reason, no fit score, no exercise score): the person decides;
 * - interviewer material follows the independence rule: an interviewer never
 *   receives previous phases' feedbacks, outcomes, reasons, the triage note
 *   or the practical information already recorded;
 * - candidate-written text (the CV) is delimited as data;
 * - the CV URL is never returned.
 */

import { APPLICATION_PHASE_STATUS_PRESENTATION } from "@/components/applications/application-phase-presentation";
import { getApplicationStagePresentation } from "@/components/applications/application-stage";
import { PHASE_TYPE_LABEL } from "@/components/positions/phase-presentation";
import { ENGAGEMENT_TYPE_LABEL } from "@/components/positions/position-status";
import {
  PREPARATION_ITEM_ORIGIN_LABEL,
  SESSION_STATUS_PRESENTATION,
  EXERCISE_OUTCOME_LABEL,
} from "@/components/sessions/session-presentation";
import type { ApplicationDetail } from "@/lib/data/applications";
import type { PhasePreparationRow } from "@/lib/data/phase-preparations";
import type {
  SchedulingData,
  SessionPreparationView,
} from "@/lib/data/sessions";
import type { ActorType } from "@/lib/prisma/client";
import { isPhasePrepared } from "@/lib/utils/phase-readiness";
import { formatSessionDateTime } from "@/lib/utils/session-calendar";
import { links } from "./links";
import { wrapUntrusted } from "./untrusted";

const fullName = (person: { firstName: string; lastName: string }) =>
  `${person.firstName} ${person.lastName}`.trim();

// ====================
// APPLICATION
// ====================

export type McpApplicationView = ReturnType<typeof buildApplicationView>;

/**
 * One application for the token user. The responsible (and the
 * administrator) receives the story of the phases with the submitted
 * feedbacks; an interviewer receives only the path and their own sessions,
 * never the stage (outcome) of the application.
 */
export function buildApplicationView(
  detail: ApplicationDetail,
  actorType: ActorType,
  userId: string,
  cvText?: string | null,
) {
  const base = {
    id: detail.id,
    candidate: {
      id: detail.candidate.id,
      name: fullName(detail.candidate),
      doNotContact: detail.candidate.doNotContact,
    },
    position: {
      id: detail.position.id,
      title: detail.position.title,
      engagementType: ENGAGEMENT_TYPE_LABEL[detail.position.engagementType],
      owner: detail.position.ownerName,
    },
    url: links.application(detail.id),
    ...(cvText !== undefined
      ? { cv: cvText ? wrapUntrusted("cv", cvText) : "CV non disponibile o non leggibile." }
      : {}),
  };

  if (actorType === "interviewer") {
    return {
      ...base,
      phases: [
        ...detail.phases.map((phase) => ({
          name: phase.name,
          type: PHASE_TYPE_LABEL[phase.type],
        })),
        ...detail.futurePhases.map((phase) => ({
          name: phase.name,
          type: PHASE_TYPE_LABEL[phase.type],
        })),
      ],
      mySessions: detail.phases.flatMap((phase) =>
        phase.sessions
          .filter((session) =>
            session.interviewers.some((person) => person.userId === userId),
          )
          .map((session) => ({
            sessionId: session.id,
            phaseName: phase.name,
            status: SESSION_STATUS_PRESENTATION[session.status].label,
            scheduledAt: formatSessionDateTime(session.scheduledAt),
            url: links.session(session.id),
          })),
      ),
    };
  }

  return {
    ...base,
    // The outcome of the application (Assunto, Scartato, ...) is for the
    // responsible and the administrator only
    stage: getApplicationStagePresentation(detail.stage).label,
    candidate: {
      ...base.candidate,
      doNotContactNote: detail.candidate.doNotContactNote,
    },
    triageNote: detail.triage.note,
    practicalInfo: detail.practicalInfo,
    resumeSummary: detail.resumeEvaluation
      ? {
          strengths: detail.resumeEvaluation.strengths,
          weaknesses: detail.resumeEvaluation.weaknesses,
        }
      : null,
    phases: detail.phases.map((phase) => ({
      applicationPhaseId: phase.applicationPhaseId,
      positionPhaseId: phase.positionPhaseId,
      name: phase.name,
      type: PHASE_TYPE_LABEL[phase.type],
      status: APPLICATION_PHASE_STATUS_PRESENTATION[phase.status].label,
      prepared: phase.isPrepared,
      sessions: phase.sessions.map((session) => ({
        sessionId: session.id,
        status: SESSION_STATUS_PRESENTATION[session.status].label,
        scheduledAt: formatSessionDateTime(session.scheduledAt),
        interviewers: session.interviewers.map((person) => person.name),
        feedbacks: session.feedbacks.map((feedback) => ({
          interviewer: feedback.interviewerName,
          notes: feedback.notes,
          exerciseOutcome: feedback.exerciseOutcome
            ? EXERCISE_OUTCOME_LABEL[feedback.exerciseOutcome]
            : null,
          items: feedback.items.map((item) => ({
            text: item.text,
            checked: item.checked,
            note: item.note,
          })),
        })),
        url: links.session(session.id),
      })),
    })),
    futurePhases: detail.futurePhases.map((phase) => ({
      positionPhaseId: phase.positionPhaseId,
      name: phase.name,
      type: PHASE_TYPE_LABEL[phase.type],
      prepared: phase.isPrepared,
    })),
    decisionRecorded: detail.decision !== null,
    decisionUrl: links.applicationDecision(detail.id),
  };
}

// ====================
// SESSION
// ====================

/**
 * The preparation of one session: only what the session page shows the
 * interviewer (CV on request, checklist and questions of the phase, the
 * session's personalized questions, exercise, meeting link).
 */
export function buildSessionView(
  session: SessionPreparationView,
  cvText?: string | null,
) {
  return {
    id: session.id,
    status: SESSION_STATUS_PRESENTATION[session.status].label,
    editableQuestions: session.status === "scheduled",
    scheduledAt: formatSessionDateTime(session.scheduledAt),
    durationMinutes: session.durationMinutes,
    meetingUrl: session.meetingUrl,
    candidateName: fullName(session.candidate),
    position: { id: session.position.id, title: session.position.title },
    phase: {
      id: session.phase.id,
      name: session.phase.name,
      type: PHASE_TYPE_LABEL[session.phase.type],
    },
    interviewers: session.interviewers.map((person) => person.name),
    checklist: session.checklist.map((item) => item.text),
    phaseQuestions: session.questions.map((item) => item.text),
    personalizedQuestions: session.personalizedQuestions.map((item) => ({
      text: item.text,
      origin: item.origin,
      originLabel:
        PREPARATION_ITEM_ORIGIN_LABEL[
          item.origin as keyof typeof PREPARATION_ITEM_ORIGIN_LABEL
        ] ?? item.origin,
      sourceRef: item.sourceRef,
    })),
    exercise: session.exercise
      ? {
          title: session.exercise.title,
          timeLimit: session.exercise.timeLimit,
          questionCount: session.exercise.questionCount,
        }
      : null,
    url: links.session(session.id),
    liveUrl: links.sessionLive(session.id),
    ...(cvText !== undefined
      ? { cv: cvText ? wrapUntrusted("cv", cvText) : "CV non disponibile o non leggibile." }
      : {}),
  };
}

// ====================
// PHASE PREPARATION
// ====================

/** Readiness of a stored preparation: the same rule as the board */
export function isPreparationRowPrepared(row: PhasePreparationRow): boolean {
  return isPhasePrepared({
    _count: {
      items: row.items.filter((item) => item.kind === "checklist").length,
      interviewers: row.interviewers.length,
    },
  });
}

export function buildPhasePreparationView(row: PhasePreparationRow) {
  return {
    positionPhaseId: row.positionPhaseId,
    positionId: row.positionId,
    phaseName: row.phaseName,
    phaseType: PHASE_TYPE_LABEL[row.phaseType],
    version: row.version,
    prepared: isPreparationRowPrepared(row),
    checklist: row.items
      .filter((item) => item.kind === "checklist")
      .map((item) => item.text),
    questions: row.items
      .filter((item) => item.kind === "question")
      .map((item) => item.text),
    interviewers: row.interviewers.map((person) => ({
      userId: person.userId,
      name: person.name,
    })),
    exercise: row.exercise ? { id: row.exercise.id, title: row.exercise.title } : null,
    url: links.phasePreparation(row.positionId, row.positionPhaseId),
  };
}

// ====================
// SCHEDULING
// ====================

export function buildSchedulingView(data: SchedulingData) {
  const names = new Map(
    data.interviewerOptions.map((option) => [option.id, option.name]),
  );
  return {
    applicationPhaseId: data.applicationPhaseId,
    applicationId: data.applicationId,
    candidateName: data.candidateName,
    positionTitle: data.positionTitle,
    phaseName: data.phaseName,
    prepared: data.isPrepared,
    preparationUrl: links.phasePreparation(data.positionId, data.positionPhaseId),
    defaultInterviewers: data.defaultInterviewerIds.map((id) => ({
      userId: id,
      name: names.get(id) ?? id,
    })),
    interviewerOptions: data.interviewerOptions.map((option) => ({
      userId: option.id,
      name: option.name,
    })),
    activeSessionUrl: data.activeSessionId
      ? links.session(data.activeSessionId)
      : null,
    url: links.newSession(data.applicationId, data.applicationPhaseId),
  };
}
