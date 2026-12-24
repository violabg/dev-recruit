/** Read-only assistant views omit emails, scores, decisions and CV links. */
import type { CandidateWithRelations } from "@/lib/data/candidates";
import type { SessionLiveView, SessionPreparationView } from "@/lib/data/sessions";
import { APPLICATION_PHASE_STATUS_PRESENTATION } from "@/lib/presentation/application-phase";
import { getApplicationStagePresentation } from "@/lib/presentation/application-stage";
import { fullName } from "@/lib/presentation/person";
import { PHASE_TYPE_LABEL } from "@/lib/presentation/phase";
import { ENGAGEMENT_TYPE_LABEL } from "@/lib/presentation/position-status";
import {
  ADVANCE_OPINION_LABEL,
  EXERCISE_OUTCOME_LABEL,
  PREPARATION_ITEM_ORIGIN_LABEL,
  SESSION_STATUS_PRESENTATION,
} from "@/lib/presentation/session";
import { routes } from "@/lib/routes";
import type { ApplicationView } from "@/lib/services/visibility";
import { isClosedStage } from "@/lib/utils/application-stage";
import { formatShortDate } from "@/lib/utils/dates";
import { formatSessionDateTime } from "@/lib/utils/session-calendar";
import { wrapCv } from "./cv";

/** A CV sent again waits for a choice: every text read is still the current one */
const newResumeNote = (receivedAt: Date | null) =>
  receivedAt &&
  `Nuovo CV arrivato il ${formatShortDate(receivedAt)}, da accettare o scartare nella scheda. Testo e sintesi letti qui sono del CV attuale, non del nuovo.`;

/** What is left to do around the phases of an application */
export type ApplicationFollowUps = {
  /** When the candidate was told the outcome of this closure */
  notifiedAt: Date | null;
  /** When a new CV, still to accept or discard, arrived */
  newResumeAt: Date | null;
};

/** Whether the candidate of a closed application knows how it ended */
function candidateNotice(doNotContact: boolean, notifiedAt: Date | null) {
  if (notifiedAt) return `Avvisato il ${formatShortDate(notifiedAt)}`;
  return doNotContact ? "Non va avvisato: non ricontattare" : "Da avvisare";
}

export function buildApplicationView(
  detail: ApplicationView,
  cvText?: string | null,
  followUps: ApplicationFollowUps = { notifiedAt: null, newResumeAt: null },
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
    // The outcome of the application (Assunzione, Non prosegue, ...) is for the
    // responsible and the administrator only
    stage: getApplicationStagePresentation(detail.stage).label,
    candidate: {
      ...base.candidate,
      doNotContact: detail.candidate.doNotContact,
      doNotContactNote: detail.candidate.doNotContactNote,
      newResume: newResumeNote(followUps.newResumeAt),
    },
    ...(isClosedStage(detail.stage)
      ? {
          candidateNotice: candidateNotice(
            detail.candidate.doNotContact,
            followUps.notifiedAt,
          ),
        }
      : {}),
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
        feedbackSentBy: session.interviewers
          .filter((person) => session.submittedBy.includes(person.userId))
          .map((person) => person.name),
        // Sent but not readable: the viewer is on the panel and has not sent theirs
        feedbacksHidden:
          session.submittedBy.length > 0 && session.feedbacks.length === 0,
        feedbacks: session.feedbacks.map((feedback) => ({
          interviewer: feedback.interviewerName,
          notes: feedback.notes,
          wouldAdvance: feedback.opinion
            ? ADVANCE_OPINION_LABEL[feedback.opinion]
            : null,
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
    feedbackPath: routes.sessionFeedback(session.id),
    ...(cvText !== undefined
      ? { cv: cvText ? wrapCv(cvText) : "CV non disponibile o non leggibile." }
      : {}),
  };
}

// ====================
// CANDIDATE (STRICT PRIVACY)
// ====================

/**
 * Candidate detail for the assistant: omits email, date of birth, raw CV URL,
 * scores and decision details. CV text is attached only when explicitly asked.
 */
export function buildCandidateView(
  candidate: CandidateWithRelations,
  cvText?: string | null,
) {
  return {
    id: candidate.id,
    name: fullName(candidate),
    hasResume: Boolean(candidate.resumeUrl),
    doNotContact: candidate.doNotContact,
    doNotContactNote: candidate.doNotContactNote,
    newResume: newResumeNote(candidate.proposedResumeAt),
    path: routes.candidate(candidate.id),
    editPath: routes.candidateEdit(candidate.id),
    applications: candidate.applications.map((application) => ({
      applicationId: application.id,
      positionId: application.positionId,
      positionTitle: application.position.title,
      stage: getApplicationStagePresentation(application.stage).label,
      path: routes.application(application.id),
    })),
    ...(cvText !== undefined
      ? { cv: cvText ? wrapCv(cvText) : "CV non disponibile o non leggibile." }
      : {}),
  };
}

// ====================
// SESSION FEEDBACK (STRICT PRIVACY)
// ====================

const ATTEMPT_STATUS_LABEL: Record<string, string> = {
  pending: "In attesa di avvio",
  in_progress: "In corso",
  completed: "Completato",
  expired: "Scaduto",
};

/**
 * Viewer's own feedback draft/status and attempt progress for one session.
 * Never exposes numeric scores, colleague feedbacks or candidate exercise token.
 */
export function buildSessionFeedbackView(live: SessionLiveView) {
  const rawAnswers = live.exerciseAttempt?.answers;
  const answeredCount =
    rawAnswers && typeof rawAnswers === "object" && !Array.isArray(rawAnswers)
      ? Object.values(rawAnswers).filter(
          (answer) => typeof answer === "string" && answer.trim().length > 0,
        ).length
      : 0;

  return {
    sessionId: live.id,
    status: SESSION_STATUS_PRESENTATION[live.status].label,
    scheduledAt: formatSessionDateTime(live.scheduledAt),
    candidateName: fullName(live.candidate),
    positionTitle: live.position.title,
    phaseName: live.phase.name,
    isInterviewer: live.isInterviewer,
    path: routes.session(live.id),
    livePath: routes.sessionLive(live.id),
    feedbackPath: routes.sessionFeedback(live.id),
    myFeedback: live.myFeedback
      ? {
          status: live.myFeedback.status === "submitted" ? "Inviato" : "Bozza",
          notes: live.myFeedback.notes,
          wouldAdvance: live.myFeedback.opinion
            ? ADVANCE_OPINION_LABEL[live.myFeedback.opinion]
            : null,
          exerciseOutcome: live.myFeedback.exerciseOutcome
            ? EXERCISE_OUTCOME_LABEL[live.myFeedback.exerciseOutcome]
            : null,
          practicalInfo: live.myFeedback.practicalInfo,
          items: live.myFeedback.items.map((item) => ({
            kind: item.kind,
            text: item.text,
            checked: item.checked,
            note: item.note,
          })),
        }
      : null,
    exerciseAttempt: live.exerciseAttempt
      ? {
          status:
            ATTEMPT_STATUS_LABEL[live.exerciseAttempt.status] ??
            live.exerciseAttempt.status,
          totalQuestions: live.exerciseAttempt.questions.length,
          answeredCount,
        }
      : null,
  };
}
