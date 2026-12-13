/** Read-only assistant views omit scores, decisions and CV links. */
import { fullName } from "@/lib/presentation/person";
import { APPLICATION_PHASE_STATUS_PRESENTATION } from "@/lib/presentation/application-phase";
import { getApplicationStagePresentation } from "@/lib/presentation/application-stage";
import { PHASE_TYPE_LABEL } from "@/lib/presentation/phase";
import { ENGAGEMENT_TYPE_LABEL } from "@/lib/presentation/position-status";
import {
  PREPARATION_ITEM_ORIGIN_LABEL,
  SESSION_STATUS_PRESENTATION,
  EXERCISE_OUTCOME_LABEL,
} from "@/lib/presentation/session";
import type { SessionPreparationView } from "@/lib/data/sessions";
import type { ApplicationView } from "@/lib/services/visibility";
import { formatSessionDateTime } from "@/lib/utils/session-calendar";
import { routes } from "@/lib/routes";
import { wrapCv } from "./cv";

export function buildApplicationView(
  detail: ApplicationView,
  cvText?: string | null,
) {
  const base = {
    id: detail.id,
    candidate: { id: detail.candidate.id, name: fullName(detail.candidate) },
    position: {
      id: detail.position.id,
      title: detail.position.title,
      owner: detail.position.ownerName,
    },
    path: routes.application(detail.id),
    ...(cvText !== undefined
      ? { cv: cvText ? wrapCv(cvText) : "CV non disponibile o non leggibile." }
      : {}),
  };

  if (detail.access === "interviewer") {
    return {
      ...base,
      mySessions: detail.sessions.map((session) => ({
        sessionId: session.id,
        phaseName: session.phaseName,
        status: SESSION_STATUS_PRESENTATION[session.status].label,
        scheduledAt: formatSessionDateTime(session.scheduledAt),
        path: routes.session(session.id),
      })),
    };
  }

  return {
    ...base,
    position: {
      ...base.position,
      engagementType: ENGAGEMENT_TYPE_LABEL[detail.position.engagementType],
    },
    // The outcome of the application (Assunto, Scartato, ...) is for the
    // responsible and the administrator only
    stage: getApplicationStagePresentation(detail.stage).label,
    candidate: {
      ...base.candidate,
      doNotContact: detail.candidate.doNotContact,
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
        path: routes.session(session.id),
      })),
    })),
    futurePhases: detail.futurePhases.map((phase) => ({
      positionPhaseId: phase.positionPhaseId,
      name: phase.name,
      type: PHASE_TYPE_LABEL[phase.type],
      prepared: phase.isPrepared,
    })),
    decisionRecorded: detail.decision !== null,
    decisionPath: routes.applicationDecision(detail.id),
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
    path: routes.session(session.id),
    livePath: routes.sessionLive(session.id),
    ...(cvText !== undefined
      ? { cv: cvText ? wrapCv(cvText) : "CV non disponibile o non leggibile." }
      : {}),
  };
}
