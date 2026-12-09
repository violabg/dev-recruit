/**
 * Admin corrections
 *
 * Writes of the admin area: any field of any entity, in any state, without
 * the flow's state rules (which bind the working area only). Records nothing
 * extra: no audit trail in the POC. Domain only: no Next.js import.
 */

import prisma from "@/lib/prisma";
import { Prisma } from "@/lib/prisma/client";
import type { PrismaClient } from "@/lib/prisma/client";
import type {
  AdminApplicationFormData,
  AdminApplicationPhaseFormData,
  AdminDecisionFormData,
  AdminFeedbackFormData,
  AdminPositionFormData,
  AdminSessionFormData,
} from "@/lib/schemas/admin";
import type { PositionPhaseFormData } from "@/lib/schemas/position-phase";
import {
  invalidatePositionCache,
  invalidatePositionPhaseCache,
} from "@/lib/utils/cache-utils";
import { refreshPhaseStatus } from "./application-phases";
import { createFeedbackDrafts } from "./session-feedback";
import { assertPositionOwnerEligible } from "./position-owner";
import { UserError } from "./user-error";

type AdminClient = PrismaClient | Prisma.TransactionClient;
type SessionStatus = AdminSessionFormData["status"];

const STARTED_SESSION_STATUSES: SessionStatus[] = ["in_progress", "completed"];

const NOT_FOUND_MESSAGE = "Elemento non trovato";
const DUPLICATE_CANDIDATE_EMAIL_MESSAGE =
  "Email già usata da un altro candidato";

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

// ====================
// POSITIONS
// ====================

/**
 * Updates every field of a position. The engagement type is always editable:
 * the work-area rule (no change after the first application) does not apply
 * here.
 */
export async function adminUpdatePosition(
  positionId: string,
  input: AdminPositionFormData,
): Promise<void> {
  const existing = await prisma.position.findUnique({
    where: { id: positionId },
    select: { id: true },
  });
  if (!existing) {
    throw new UserError(NOT_FOUND_MESSAGE);
  }

  await assertPositionOwnerEligible(prisma, input.ownerId);

  await prisma.position.update({
    where: { id: positionId },
    data: {
      title: input.title,
      description: input.description?.trim() || null,
      ownerId: input.ownerId,
      status: input.status,
      engagementType: input.engagementType,
      ...(input.experienceLevel !== undefined
        ? { experienceLevel: input.experienceLevel }
        : {}),
      ...(input.skills !== undefined ? { skills: input.skills } : {}),
      ...(input.softSkills !== undefined
        ? { softSkills: input.softSkills }
        : {}),
      ...(input.contractType !== undefined
        ? { contractType: input.contractType.trim() || null }
        : {}),
    },
  });

  invalidatePositionCache(positionId);
}

/**
 * Deletes a position and everything the database cascade removes with it
 * (phases, preparations, exercises, applications, exercise attempts, evaluations,
 * sessions…). Having applications is not a reason to refuse: that is a
 * work-area rule.
 */
export async function adminDeletePosition(positionId: string): Promise<void> {
  const position = await prisma.position.findUnique({
    where: { id: positionId },
    select: { id: true },
  });
  if (!position) {
    throw new UserError(NOT_FOUND_MESSAGE);
  }

  await prisma.position.delete({ where: { id: positionId } });

  invalidatePositionCache(positionId, { deleted: true });
}

/** Changes the name and the type of a phase, in any position state. */
export async function adminUpdatePositionPhase(
  phaseId: string,
  input: PositionPhaseFormData,
): Promise<void> {
  const phase = await prisma.positionPhase.findUnique({
    where: { id: phaseId },
    select: { positionId: true },
  });
  if (!phase) {
    throw new UserError(NOT_FOUND_MESSAGE);
  }

  await prisma.positionPhase.update({
    where: { id: phaseId },
    data: { name: input.name, type: input.type },
  });

  invalidatePositionPhaseCache(phase.positionId, phaseId);
}

/** Deletes a phase; the cascade removes its preparation and exercise. */
export async function adminDeletePositionPhase(
  phaseId: string,
): Promise<void> {
  const phase = await prisma.positionPhase.findUnique({
    where: { id: phaseId },
    select: { positionId: true },
  });
  if (!phase) {
    throw new UserError(NOT_FOUND_MESSAGE);
  }

  await prisma.positionPhase.delete({ where: { id: phaseId } });

  invalidatePositionPhaseCache(phase.positionId, phaseId, { deleted: true });
}

// ====================
// CANDIDATES
// ====================

export async function adminUpdateCandidate(
  client: AdminClient,
  id: string,
  data: {
    firstName: string;
    lastName: string;
    email: string;
    doNotContact: boolean;
    doNotContactNote: string | null;
  }
): Promise<{ candidateId: string; positionIds: string[] }> {
  const candidate = await client.candidate.findUnique({
    where: { id },
    select: {
      id: true,
      applications: { select: { positionId: true } },
    },
  });
  if (!candidate) {
    throw new UserError(NOT_FOUND_MESSAGE);
  }

  const other = await client.candidate.findFirst({
    where: { email: data.email, id: { not: id } },
    select: { id: true },
  });
  if (other) {
    throw new UserError(DUPLICATE_CANDIDATE_EMAIL_MESSAGE);
  }

  await client.candidate.update({
    where: { id },
    data: {
      firstName: data.firstName,
      lastName: data.lastName,
      email: data.email,
      doNotContact: data.doNotContact,
      doNotContactNote: data.doNotContactNote,
    },
  });

  return {
    candidateId: id,
    positionIds: unique(candidate.applications.map((row) => row.positionId)),
  };
}

export async function adminDeleteCandidate(
  client: AdminClient,
  id: string
): Promise<{
  candidateId: string;
  positionIds: string[];
  resumeUrl: string | null;
}> {
  const candidate = await client.candidate.findUnique({
    where: { id },
    select: {
      id: true,
      resumeUrl: true,
      applications: { select: { positionId: true } },
    },
  });
  if (!candidate) {
    throw new UserError(NOT_FOUND_MESSAGE);
  }

  await client.candidate.delete({ where: { id } });

  return {
    candidateId: id,
    positionIds: unique(candidate.applications.map((row) => row.positionId)),
    resumeUrl: candidate.resumeUrl,
  };
}

// ====================
// APPLICATIONS
// ====================

/** Writes every field of the application; the flow rules do not apply. */
export async function adminUpdateApplication(
  client: AdminClient,
  id: string,
  data: AdminApplicationFormData,
): Promise<{
  applicationId: string;
  candidateId: string;
  positionId: string;
}> {
  const application = await client.application.findUnique({
    where: { id },
    select: {
      id: true,
      candidateId: true,
      positionId: true,
      decision: true,
    },
  });
  if (!application) {
    throw new UserError(NOT_FOUND_MESSAGE);
  }

  const reopened =
    application.decision !== null &&
    (data.stage === "triage" || data.stage === "in_phases");

  await client.application.update({
    where: { id },
    data: {
      stage: data.stage,
      stageChangedAt: new Date(),
      triageReasonId: data.triageReasonId,
      triageNote: data.triageNote,
      practicalInfo: data.practicalInfo
        ? (JSON.parse(JSON.stringify(data.practicalInfo)) as Prisma.InputJsonValue)
        : Prisma.JsonNull,
      ...(reopened
        ? {
            decision: null,
            decisionReasonId: null,
            decisionNote: null,
            decisionSalary: null,
            decisionContractType: null,
            decisionDailyRate: null,
            decisionDurationMonths: null,
            decidedBy: null,
            decidedAt: null,
          }
        : {}),
    },
  });

  return {
    applicationId: id,
    candidateId: application.candidateId,
    positionId: application.positionId,
  };
}

export async function adminDeleteApplication(
  client: AdminClient,
  id: string,
): Promise<{
  applicationId: string;
  candidateId: string;
  positionId: string;
}> {
  const application = await client.application.findUnique({
    where: { id },
    select: { id: true, candidateId: true, positionId: true },
  });
  if (!application) {
    throw new UserError(NOT_FOUND_MESSAGE);
  }

  await client.application.delete({ where: { id } });

  return {
    applicationId: id,
    candidateId: application.candidateId,
    positionId: application.positionId,
  };
}

/** Edits or undoes the progress of one application phase. */
export async function adminUpdateApplicationPhase(
  client: AdminClient,
  id: string,
  data: AdminApplicationPhaseFormData,
): Promise<{
  applicationId: string;
  candidateId: string;
  positionId: string;
  applicationPhaseId: string;
}> {
  const phase = await client.applicationPhase.findUnique({
    where: { id },
    select: {
      id: true,
      application: {
        select: { id: true, candidateId: true, positionId: true },
      },
    },
  });
  if (!phase) {
    throw new UserError(NOT_FOUND_MESSAGE);
  }

  await client.applicationPhase.update({
    where: { id },
    data: {
      status: data.status,
      outcome: data.outcome,
      reasonId: data.reasonId,
      note: data.note,
    },
  });

  return {
    applicationId: phase.application.id,
    candidateId: phase.application.candidateId,
    positionId: phase.application.positionId,
    applicationPhaseId: id,
  };
}

export async function adminDeleteApplicationPhase(
  client: AdminClient,
  id: string,
): Promise<{
  applicationId: string;
  candidateId: string;
  positionId: string;
  applicationPhaseId: string;
}> {
  const phase = await client.applicationPhase.findUnique({
    where: { id },
    select: {
      id: true,
      application: {
        select: { id: true, candidateId: true, positionId: true },
      },
    },
  });
  if (!phase) {
    throw new UserError(NOT_FOUND_MESSAGE);
  }

  await client.applicationPhase.delete({ where: { id } });

  return {
    applicationId: phase.application.id,
    candidateId: phase.application.candidateId,
    positionId: phase.application.positionId,
    applicationPhaseId: id,
  };
}

/** Records, changes or clears the final decision; clearing returns to in_phases. */
export async function adminUpdateDecision(
  client: AdminClient,
  applicationId: string,
  data: AdminDecisionFormData,
): Promise<{
  applicationId: string;
  candidateId: string;
  positionId: string;
}> {
  const application = await client.application.findUnique({
    where: { id: applicationId },
    select: { id: true, candidateId: true, positionId: true },
  });
  if (!application) {
    throw new UserError(NOT_FOUND_MESSAGE);
  }

  await client.application.update({
    where: { id: applicationId },
    data:
      data.decision === null
        ? {
            decision: null,
            decisionReasonId: null,
            decisionNote: null,
            decisionSalary: null,
            decisionContractType: null,
            decisionDailyRate: null,
            decisionDurationMonths: null,
            decidedBy: null,
            decidedAt: null,
            stage: "in_phases",
            stageChangedAt: new Date(),
          }
        : {
            decision: data.decision,
            decisionReasonId: data.decisionReasonId,
            decisionNote: data.decisionNote,
            decisionSalary: data.decisionSalary,
            decisionContractType: data.decisionContractType,
            decisionDailyRate: data.decisionDailyRate,
            decisionDurationMonths: data.decisionDurationMonths,
            stage: data.decision,
            stageChangedAt: new Date(),
          },
  });

  return {
    applicationId,
    candidateId: application.candidateId,
    positionId: application.positionId,
  };
}

// ====================
// EXERCISES AND QUESTIONS
// ====================

export async function adminUpdateExercise(
  client: AdminClient,
  id: string,
  data: { title: string; timeLimit: number | null }
): Promise<{ exerciseId: string; positionId: string | null }> {
  const exercise = await client.exercise.findUnique({
    where: { id },
    select: { id: true, positionId: true },
  });
  if (!exercise) {
    throw new UserError(NOT_FOUND_MESSAGE);
  }

  await client.exercise.update({
    where: { id },
    data: { title: data.title, timeLimit: data.timeLimit },
  });

  return { exerciseId: id, positionId: exercise.positionId };
}

export async function adminDeleteExercise(
  client: AdminClient,
  id: string
): Promise<{ exerciseId: string; positionId: string | null }> {
  const exercise = await client.exercise.findUnique({
    where: { id },
    select: { id: true, positionId: true },
  });
  if (!exercise) {
    throw new UserError(NOT_FOUND_MESSAGE);
  }

  await client.exercise.delete({ where: { id } });

  return { exerciseId: id, positionId: exercise.positionId };
}

/**
 * Deletes a question and its exercise links (database cascade). Question content
 * is edited only in the exercise editor, through saveExercise.
 */
export async function adminDeleteQuestion(
  client: AdminClient,
  id: string
): Promise<{
  questionId: string;
  exerciseIds: string[];
  archiveUrl: string | null;
}> {
  const question = await client.question.findUnique({
    where: { id },
    select: {
      id: true,
      archiveUrl: true,
      exerciseQuestions: { select: { exerciseId: true } },
    },
  });
  if (!question) {
    throw new UserError(NOT_FOUND_MESSAGE);
  }

  await client.question.delete({ where: { id } });

  return {
    questionId: id,
    exerciseIds: unique(question.exerciseQuestions.map((row) => row.exerciseId)),
    archiveUrl: question.archiveUrl,
  };
}

// ====================
// SESSIONS AND FEEDBACKS
// ====================

async function sessionRef(client: AdminClient, id: string) {
  const session = await client.phaseSession.findUnique({
    where: { id },
    select: {
      applicationPhaseId: true,
      applicationPhase: {
        select: {
          applicationId: true,
          application: { select: { candidateId: true, positionId: true } },
        },
      },
    },
  });
  if (!session) {
    throw new UserError(NOT_FOUND_MESSAGE);
  }
  return session;
}

/**
 * Puts a session's phase back in line after a correction, as the flow would
 * leave it: every panel member of a started session holds a feedback to write
 * (the flow creates the drafts on start), and the phase status follows from
 * the sessions and feedback that remain.
 */
async function settlePhase(
  client: AdminClient,
  applicationPhaseId: string,
  session?: { id: string; status: SessionStatus },
): Promise<void> {
  const tx = client as Prisma.TransactionClient;
  if (session && STARTED_SESSION_STATUSES.includes(session.status)) {
    await createFeedbackDrafts(tx, session.id);
  }
  await refreshPhaseStatus(tx, applicationPhaseId);
}

export async function adminUpdateSession(
  client: AdminClient,
  id: string,
  data: AdminSessionFormData,
): Promise<{
  applicationId: string;
  candidateId: string;
  positionId: string;
  sessionId: string;
  applicationPhaseId: string;
}> {
  const session = await sessionRef(client, id);

  await client.phaseSession.update({
    where: { id },
    data: {
      scheduledAt: new Date(data.scheduledAt),
      durationMinutes: data.durationMinutes,
      meetingUrl: data.meetingUrl,
      status: data.status,
    },
  });

  await settlePhase(client, session.applicationPhaseId, {
    id,
    status: data.status,
  });

  return {
    applicationId: session.applicationPhase.applicationId,
    candidateId: session.applicationPhase.application.candidateId,
    positionId: session.applicationPhase.application.positionId,
    sessionId: id,
    applicationPhaseId: session.applicationPhaseId,
  };
}

export async function adminDeleteSession(
  client: AdminClient,
  id: string,
): Promise<{
  applicationId: string;
  candidateId: string;
  positionId: string;
  sessionId: string;
  applicationPhaseId: string;
}> {
  const session = await sessionRef(client, id);

  await client.phaseSession.delete({ where: { id } });
  await settlePhase(client, session.applicationPhaseId);

  return {
    applicationId: session.applicationPhase.applicationId,
    candidateId: session.applicationPhase.application.candidateId,
    positionId: session.applicationPhase.application.positionId,
    sessionId: id,
    applicationPhaseId: session.applicationPhaseId,
  };
}

async function feedbackRef(client: AdminClient, id: string) {
  const feedback = await client.sessionFeedback.findUnique({
    where: { id },
    select: {
      session: {
        select: {
          id: true,
          status: true,
          applicationPhaseId: true,
          applicationPhase: {
            select: {
              applicationId: true,
              application: {
                select: { candidateId: true, positionId: true },
              },
            },
          },
        },
      },
    },
  });
  if (!feedback) {
    throw new UserError(NOT_FOUND_MESSAGE);
  }
  return feedback;
}

/** Edits notes and exercise outcome; reopening returns the feedback to draft. */
export async function adminUpdateFeedback(
  client: AdminClient,
  id: string,
  data: AdminFeedbackFormData,
): Promise<{
  applicationId: string;
  candidateId: string;
  positionId: string;
  sessionId: string;
  applicationPhaseId: string;
  feedbackId: string;
}> {
  const feedback = await feedbackRef(client, id);

  await client.sessionFeedback.update({
    where: { id },
    data: {
      notes: data.notes,
      exerciseOutcome: data.exerciseOutcome,
      ...(data.reopen
        ? { status: "draft", submittedAt: null }
        : {}),
    },
  });

  await settlePhase(client, feedback.session.applicationPhaseId);

  return {
    applicationId: feedback.session.applicationPhase.applicationId,
    candidateId: feedback.session.applicationPhase.application.candidateId,
    positionId: feedback.session.applicationPhase.application.positionId,
    sessionId: feedback.session.id,
    applicationPhaseId: feedback.session.applicationPhaseId,
    feedbackId: id,
  };
}

/** Deletes a feedback; on a started session the interviewer starts again from an empty draft. */
export async function adminDeleteFeedback(
  client: AdminClient,
  id: string,
): Promise<{
  applicationId: string;
  candidateId: string;
  positionId: string;
  sessionId: string;
  applicationPhaseId: string;
  feedbackId: string;
}> {
  const feedback = await feedbackRef(client, id);

  await client.sessionFeedback.delete({ where: { id } });
  await settlePhase(
    client,
    feedback.session.applicationPhaseId,
    feedback.session,
  );

  return {
    applicationId: feedback.session.applicationPhase.applicationId,
    candidateId: feedback.session.applicationPhase.application.candidateId,
    positionId: feedback.session.applicationPhase.application.positionId,
    sessionId: feedback.session.id,
    applicationPhaseId: feedback.session.applicationPhaseId,
    feedbackId: id,
  };
}
