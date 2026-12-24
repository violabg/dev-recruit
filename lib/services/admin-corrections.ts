/**
 * Admin corrections
 *
 * Writes of the admin area: any field of any entity, in any state, without
 * the flow's state rules (which bind the working area only), and the guided
 * corrections that undo one decision of the flow keeping application, phase,
 * session and feedback consistent. Every correction needs an admin and a
 * reason, and is recorded in the history (history.ts) with the values before
 * and after. A phase outcome or a final decision the admin sets carries the
 * admin's name and the moment of the correction. Domain only: no Next.js
 * import.
 */

import { db, type DbExecutor, type DbTransaction } from "@/lib/db";
import type {
  AdminApplicationFormData,
  AdminApplicationPhaseFormData,
  AdminDecisionFormData,
  AdminFeedbackFormData,
  AdminPositionFormData,
  AdminSessionFormData,
} from "@/lib/schemas/admin";
import type { PositionPhaseFormData } from "@/lib/schemas/position-phase";
import { refreshPhaseStatus } from "./application-phases";
import { createFeedbackDrafts } from "./session-feedback";
import { assertNoActiveSession, isActiveSessionStatus } from "./active-session";
import { assertPositionOwnerEligible } from "./position-owner";
import {
  recordTransfer,
  startCorrection,
  type Correction,
  type Table,
} from "./history";
import { UserError } from "./user-error";

type AdminClient = DbExecutor;
type SessionStatus = AdminSessionFormData["status"];
type Stage = AdminApplicationFormData["stage"];

const STARTED_SESSION_STATUSES: SessionStatus[] = ["in_progress", "completed"];

const NOT_FOUND_MESSAGE = "Elemento non trovato";
const DUPLICATE_CANDIDATE_EMAIL_MESSAGE =
  "Email già usata da un altro candidato";
const NOT_STOPPED_MESSAGE = "La fase non è stata fermata";
const NO_DECISION_MESSAGE = "La candidatura non ha una decisione finale";
const NOT_SENT_MESSAGE = "Il riscontro non è stato inviato";
const PHASE_DECIDED_MESSAGE = "Annulla prima la decisione della fase";
const DECISION_STANDS_MESSAGE = "Annulla prima la decisione finale";
const NOT_ADVANCED_MESSAGE = "La fase non è conclusa con Avanti";

type ApplicationRefs = {
  applicationId: string;
  candidateId: string;
  positionId: string;
};

function found<T>(row: T | null): T {
  if (!row) throw new UserError(NOT_FOUND_MESSAGE);
  return row;
}

/** The target of a correction outside an application: the history records that row */
const onRow = (
  action: string,
  entity: Table,
  entityId: string,
  positionId: string | null,
) => ({ action, entity, entityId, positionId });

/** The target of a correction inside an application: the history records the whole application */
const inApplication = (
  action: string,
  entity: Table,
  entityId: string,
  refs: ApplicationRefs,
) => ({
  action,
  entity,
  entityId,
  positionId: refs.positionId,
  applicationId: refs.applicationId,
});

/** A decision the admin sets is the admin's, now; one the admin clears has no author */
const decidedByAdmin = (decided: boolean, by: Correction) =>
  decided
    ? { decidedBy: by.actor.userId, decidedAt: new Date() }
    : { decidedBy: null, decidedAt: null };

const sameValues = (
  current: Record<string, unknown>,
  next: Record<string, unknown>,
) => Object.keys(next).every((key) => (current[key] ?? null) === (next[key] ?? null));

/** The new stage, with its date only when it changes: the date says since when the application is in it */
const toStage = (current: string, stage: Stage) =>
  current === stage ? {} : { stage, stageChangedAt: new Date() };

const NO_DECISION = {
  decision: null,
  decisionReasonId: null,
  decisionNote: null,
  decisionSalary: null,
  decisionContractType: null,
  decisionDailyRate: null,
  decisionDurationMonths: null,
  decidedBy: null,
  decidedAt: null,
} as const;

// ====================
// POSITIONS
// ====================

/**
 * Updates every field of a position. The engagement type is always editable:
 * the work-area rule (no change after the first application) does not apply
 * here. A new responsible is recorded as a transfer.
 */
export async function adminUpdatePosition(
  client: AdminClient,
  by: Correction,
  positionId: string,
  input: AdminPositionFormData,
): Promise<void> {
  const record = await startCorrection(client, by);
  const existing = found(
    await client.orm.public.Position.where({ id: positionId })
      .select("ownerId")
      .first(),
  );

  await assertPositionOwnerEligible(client, input.ownerId);

  await record(
    onRow("update", "position", positionId, positionId),
    async () => {
      await client.orm.public.Position.where({ id: positionId }).updateFirst({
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
      });
    await recordTransfer(client, {
      positionId,
      fromId: existing.ownerId,
      toId: input.ownerId,
      authorId: by.actor.userId,
    });
  });
}

/**
 * Deletes a position and everything the database cascade removes with it
 * (phases, preparations, exercises, applications, exercise attempts, evaluations,
 * sessions…). Having applications is not a reason to refuse: that is a
 * work-area rule.
 */
export async function adminDeletePosition(
  client: AdminClient,
  by: Correction,
  positionId: string,
): Promise<void> {
  const record = await startCorrection(client, by);
  found(
    await client.orm.public.Position.where({ id: positionId })
      .select("id")
      .first(),
  );

  await record(onRow("delete", "position", positionId, positionId), () =>
    client.orm.public.Position.where({ id: positionId }).deleteFirst(),
  );
}

async function pathPhase(client: AdminClient, phaseId: string) {
  return found(
    await client.orm.public.PositionPhase.where({ id: phaseId })
      .select("positionId")
      .first(),
  );
}

/** Changes the name and the type of a phase, in any position state. */
export async function adminUpdatePositionPhase(
  client: AdminClient,
  by: Correction,
  phaseId: string,
  input: PositionPhaseFormData,
): Promise<{ positionId: string }> {
  const record = await startCorrection(client, by);
  const { positionId } = await pathPhase(client, phaseId);

  await record(onRow("update", "positionPhase", phaseId, positionId), () =>
    client.orm.public.PositionPhase.where({ id: phaseId }).updateFirst({
      name: input.name,
      type: input.type,
    }),
  );
  return { positionId };
}

/** Deletes a phase; the cascade removes its preparation and exercise. */
export async function adminDeletePositionPhase(
  client: AdminClient,
  by: Correction,
  phaseId: string,
): Promise<{ positionId: string }> {
  const record = await startCorrection(client, by);
  const { positionId } = await pathPhase(client, phaseId);

  await record(onRow("delete", "positionPhase", phaseId, positionId), () =>
    client.orm.public.PositionPhase.where({ id: phaseId }).deleteFirst(),
  );
  return { positionId };
}

// ====================
// CANDIDATES
// ====================

export async function adminUpdateCandidate(
  client: AdminClient,
  by: Correction,
  id: string,
  data: {
    firstName: string;
    lastName: string;
    email: string;
    doNotContact: boolean;
    doNotContactNote: string | null;
  },
): Promise<{ candidateId: string; positionIds: string[] }> {
  const record = await startCorrection(client, by);
  const candidate = found(
    await client.orm.public.Candidate.where({ id })
      .select("id")
      .include("applications", (a) => a.select("positionId"))
      .first(),
  );

  const other = await client.orm.public.Candidate.where({ email: data.email })
    .where((c) => c.id.neq(id))
    .select("id")
    .first();
  if (other) {
    throw new UserError(DUPLICATE_CANDIDATE_EMAIL_MESSAGE);
  }

  await record(onRow("update", "candidate", id, null), () =>
    client.orm.public.Candidate.where({ id }).updateFirst({
      firstName: data.firstName,
      lastName: data.lastName,
      email: data.email,
      doNotContact: data.doNotContact,
      doNotContactNote: data.doNotContactNote,
    }),
  );

  return {
    candidateId: id,
    positionIds: candidate.applications.map((row) => row.positionId),
  };
}

export async function adminDeleteCandidate(
  client: AdminClient,
  by: Correction,
  id: string,
): Promise<{
  candidateId: string;
  positionIds: string[];
  /** The stored files that go with the candidate */
  resumeUrls: string[];
}> {
  const record = await startCorrection(client, by);
  const candidate = found(
    await client.orm.public.Candidate.where({ id })
      .select("resumeUrl", "proposedResumeUrl")
      .include("applications", (a) => a.select("positionId"))
      .first(),
  );

  await record(onRow("delete", "candidate", id, null), () =>
    client.orm.public.Candidate.where({ id }).deleteFirst(),
  );

  return {
    candidateId: id,
    positionIds: candidate.applications.map((row) => row.positionId),
    resumeUrls: [candidate.resumeUrl, candidate.proposedResumeUrl].filter(
      (url) => url !== null,
    ),
  };
}

// ====================
// APPLICATIONS
// ====================

async function applicationRef(client: AdminClient, id: string) {
  return found(
    await client.orm.public.Application.where({ id })
      .select(
        "id",
        "candidateId",
        "positionId",
        "stage",
        "decision",
        "decisionReasonId",
        "decisionNote",
        "decisionSalary",
        "decisionContractType",
        "decisionDailyRate",
        "decisionDurationMonths",
      )
      .first(),
  );
}

const refsOf = (application: {
  id: string;
  candidateId: string;
  positionId: string;
}): ApplicationRefs => ({
  applicationId: application.id,
  candidateId: application.candidateId,
  positionId: application.positionId,
});

/** Writes every field of the application; the flow rules do not apply. */
export async function adminUpdateApplication(
  client: AdminClient,
  by: Correction,
  id: string,
  data: AdminApplicationFormData,
): Promise<ApplicationRefs> {
  const record = await startCorrection(client, by);
  const application = await applicationRef(client, id);
  const refs = refsOf(application);

  const reopened =
    application.decision !== null &&
    (data.stage === "triage" || data.stage === "in_phases");

  return record(inApplication("update", "application", id, refs), async () => {
    await client.orm.public.Application.where({ id }).updateFirst({
      ...toStage(application.stage, data.stage),
      triageReasonId: data.triageReasonId,
      triageNote: data.triageNote,
      practicalInfo: data.practicalInfo ? data.practicalInfo : null,
      ...(reopened ? NO_DECISION : {}),
    });
    return refs;
  });
}

export async function adminDeleteApplication(
  client: AdminClient,
  by: Correction,
  id: string,
): Promise<ApplicationRefs> {
  const record = await startCorrection(client, by);
  const refs = refsOf(await applicationRef(client, id));

  return record(inApplication("delete", "application", id, refs), async () => {
    await client.orm.public.Application.where({ id }).deleteFirst();
    return refs;
  });
}

async function applicationPhaseRef(client: AdminClient, id: string) {
  return found(
    await client.orm.public.ApplicationPhase.where({ id })
      .select("status", "outcome", "reasonId", "note")
      .include("positionPhase", (p) => p.select("order"))
      .include("application", (a) =>
        a.select("id", "candidateId", "positionId", "stage", "decision"),
      )
      .first(),
  );
}

/** Edits or undoes the progress of one application phase. */
export async function adminUpdateApplicationPhase(
  client: AdminClient,
  by: Correction,
  id: string,
  data: AdminApplicationPhaseFormData,
): Promise<ApplicationRefs & { applicationPhaseId: string }> {
  const record = await startCorrection(client, by);
  const phase = await applicationPhaseRef(client, id);
  const refs = refsOf(phase.application);
  const decision = { outcome: data.outcome, reasonId: data.reasonId, note: data.note };

  return record(
    inApplication("update", "applicationPhase", id, refs),
    async () => {
      await client.orm.public.ApplicationPhase.where({ id }).updateFirst({
        status: data.status,
        ...decision,
        ...(sameValues(phase, decision)
          ? {}
          : decidedByAdmin(data.outcome !== null, by)),
      });
    return { ...refs, applicationPhaseId: id };
  });
}

export async function adminDeleteApplicationPhase(
  client: AdminClient,
  by: Correction,
  id: string,
): Promise<ApplicationRefs & { applicationPhaseId: string }> {
  const record = await startCorrection(client, by);
  const refs = refsOf((await applicationPhaseRef(client, id)).application);

  return record(
    inApplication("delete", "applicationPhase", id, refs),
    async () => {
      await client.orm.public.ApplicationPhase.where({ id }).deleteFirst();
      return { ...refs, applicationPhaseId: id };
    },
  );
}

/** Records, changes or clears the final decision; clearing returns to in_phases. */
export async function adminUpdateDecision(
  client: AdminClient,
  by: Correction,
  applicationId: string,
  data: AdminDecisionFormData,
): Promise<ApplicationRefs> {
  const record = await startCorrection(client, by);
  const application = await applicationRef(client, applicationId);
  const refs = refsOf(application);

  return record(
    inApplication("decision", "application", applicationId, refs),
    async () => {
      await client.orm.public.Application.where({
        id: applicationId,
      }).updateFirst({
        ...data,
        ...(sameValues(application, data)
          ? {}
          : decidedByAdmin(data.decision !== null, by)),
        ...toStage(application.stage, data.decision ?? "in_phases"),
      });
      return refs;
    },
  );
}

// ====================
// EXERCISES AND QUESTIONS
// ====================

async function exerciseRef(client: AdminClient, id: string) {
  return found(
    await client.orm.public.Exercise.where({ id }).select("positionId").first(),
  );
}

export async function adminUpdateExercise(
  client: AdminClient,
  by: Correction,
  id: string,
  data: { title: string; timeLimit: number | null },
): Promise<{ exerciseId: string; positionId: string }> {
  const record = await startCorrection(client, by);
  const { positionId } = await exerciseRef(client, id);

  await record(onRow("update", "exercise", id, positionId), () =>
    client.orm.public.Exercise.where({ id }).updateFirst({
      title: data.title,
      timeLimit: data.timeLimit,
    }),
  );

  return { exerciseId: id, positionId };
}

export async function adminDeleteExercise(
  client: AdminClient,
  by: Correction,
  id: string,
): Promise<{ exerciseId: string; positionId: string }> {
  const record = await startCorrection(client, by);
  const { positionId } = await exerciseRef(client, id);

  await record(onRow("delete", "exercise", id, positionId), () =>
    client.orm.public.Exercise.where({ id }).deleteFirst(),
  );

  return { exerciseId: id, positionId };
}

/**
 * Deletes a question and its exercise links (database cascade). Question content
 * is edited only in the exercise editor, through saveExercise.
 */
export async function adminDeleteQuestion(
  client: AdminClient,
  by: Correction,
  id: string,
): Promise<{
  questionId: string;
  exerciseIds: string[];
  archiveUrl: string | null;
}> {
  const record = await startCorrection(client, by);
  const question = found(
    await client.orm.public.Question.where({ id })
      .select("archiveUrl")
      .include("exerciseQuestions", (e) => e.select("exerciseId"))
      .first(),
  );

  await record(onRow("delete", "question", id, null), () =>
    client.orm.public.Question.where({ id }).deleteFirst(),
  );

  return {
    questionId: id,
    exerciseIds: question.exerciseQuestions.map((row) => row.exerciseId),
    archiveUrl: question.archiveUrl,
  };
}

// ====================
// SESSIONS AND FEEDBACKS
// ====================

type SessionRefs = ApplicationRefs & {
  sessionId: string;
  applicationPhaseId: string;
};

const phaseOfSession = db.orm.public.ApplicationPhase.fragment((phase) =>
  phase
    .select("applicationId", "status")
    .include("application", (a) => a.select("candidateId", "positionId")),
);

const sessionRefsOf = (
  sessionId: string,
  applicationPhaseId: string,
  phase: {
    applicationId: string;
    application: { candidateId: string; positionId: string };
  },
): SessionRefs => ({
  applicationId: phase.applicationId,
  candidateId: phase.application.candidateId,
  positionId: phase.application.positionId,
  sessionId,
  applicationPhaseId,
});

async function sessionRef(client: AdminClient, id: string) {
  const session = found(
    await client.orm.public.PhaseSession.where({ id })
      .select("applicationPhaseId")
      .include("applicationPhase", (p) => p.with(phaseOfSession))
      .first(),
  );
  return sessionRefsOf(id, session.applicationPhaseId, session.applicationPhase);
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
  const tx = client as DbTransaction;
  if (session && STARTED_SESSION_STATUSES.includes(session.status)) {
    await createFeedbackDrafts(tx, session.id);
  }
  await refreshPhaseStatus(tx, applicationPhaseId);
}

/** Date, length, link and status of a session; it never becomes the second active one of its phase. */
export async function adminUpdateSession(
  client: AdminClient,
  by: Correction,
  id: string,
  data: AdminSessionFormData,
): Promise<SessionRefs> {
  const record = await startCorrection(client, by);
  const refs = await sessionRef(client, id);
  if (isActiveSessionStatus(data.status)) {
    await assertNoActiveSession(client, refs.applicationPhaseId, id);
  }

  return record(inApplication("update", "phaseSession", id, refs), async () => {
    await client.orm.public.PhaseSession.where({ id }).updateFirst({
      scheduledAt: new Date(data.scheduledAt),
      durationMinutes: data.durationMinutes,
      meetingUrl: data.meetingUrl,
      status: data.status,
    });
    await settlePhase(client, refs.applicationPhaseId, {
      id,
      status: data.status,
    });
    return refs;
  });
}

export async function adminDeleteSession(
  client: AdminClient,
  by: Correction,
  id: string,
): Promise<SessionRefs> {
  const record = await startCorrection(client, by);
  const refs = await sessionRef(client, id);

  return record(inApplication("delete", "phaseSession", id, refs), async () => {
    await client.orm.public.PhaseSession.where({ id }).deleteFirst();
    await settlePhase(client, refs.applicationPhaseId);
    return refs;
  });
}

async function feedbackRef(client: AdminClient, id: string) {
  const feedback = found(
    await client.orm.public.SessionFeedback.where({ id })
      .select("status")
      .include("session", (s) =>
        s
          .select("id", "status", "applicationPhaseId")
          .include("applicationPhase", (p) => p.with(phaseOfSession)),
      )
      .first(),
  );
  const { session } = feedback;
  return {
    status: feedback.status,
    session,
    refs: {
      ...sessionRefsOf(session.id, session.applicationPhaseId, session.applicationPhase),
      feedbackId: id,
    },
  };
}

/** Edits opinion, notes and exercise outcome; reopening returns the feedback to draft. */
export async function adminUpdateFeedback(
  client: AdminClient,
  by: Correction,
  id: string,
  data: AdminFeedbackFormData,
): Promise<SessionRefs & { feedbackId: string }> {
  const record = await startCorrection(client, by);
  const { refs } = await feedbackRef(client, id);

  return record(
    inApplication("update", "sessionFeedback", id, refs),
    async () => {
      await client.orm.public.SessionFeedback.where({ id }).updateFirst({
        opinion: data.opinion,
        notes: data.notes,
        exerciseOutcome: data.exerciseOutcome,
        ...(data.reopen ? { status: "draft", submittedAt: null } : {}),
      });
    await settlePhase(client, refs.applicationPhaseId);
    return refs;
  });
}

/** Deletes a feedback; on a started session the interviewer starts again from an empty draft. */
export async function adminDeleteFeedback(
  client: AdminClient,
  by: Correction,
  id: string,
): Promise<SessionRefs & { feedbackId: string }> {
  const record = await startCorrection(client, by);
  const { refs, session } = await feedbackRef(client, id);

  return record(
    inApplication("delete", "sessionFeedback", id, refs),
    async () => {
      await client.orm.public.SessionFeedback.where({ id }).deleteFirst();
      await settlePhase(client, refs.applicationPhaseId, session);
      return refs;
    },
  );
}

// ====================
// GUIDED CORRECTIONS
// ====================

/** Clears the phase's decision and back in the phases; the status follows the sessions and feedback it holds */
async function reopenPhase(
  client: AdminClient,
  applicationPhaseId: string,
  application: { id: string; stage: string },
) {
  await client.orm.public.ApplicationPhase.where({
    id: applicationPhaseId,
  }).updateFirst({
    outcome: null,
    reasonId: null,
    note: null,
    decidedBy: null,
    decidedAt: null,
    status: "pending",
  });
  await refreshPhaseStatus(client as DbTransaction, applicationPhaseId);
  await client.orm.public.Application.where({ id: application.id }).updateFirst(
    toStage(application.stage, "in_phases"),
  );
}

/** Undoes a stop: the phase waits again for what its sessions give, the application is back in the phases. */
export async function adminUndoPhaseStop(
  client: AdminClient,
  by: Correction,
  applicationPhaseId: string,
): Promise<ApplicationRefs> {
  const record = await startCorrection(client, by);
  const phase = await applicationPhaseRef(client, applicationPhaseId);
  if (phase.status !== "stopped") throw new UserError(NOT_STOPPED_MESSAGE);
  const refs = refsOf(phase.application);

  return record(
    inApplication("undo-stop", "applicationPhase", applicationPhaseId, refs),
    async () => {
      await reopenPhase(client, applicationPhaseId, phase.application);
      return refs;
    },
  );
}

/** Undoes the final decision: the application waits for it again after its last phase. */
export async function adminUndoFinalDecision(
  client: AdminClient,
  by: Correction,
  applicationId: string,
): Promise<ApplicationRefs> {
  const record = await startCorrection(client, by);
  const application = await applicationRef(client, applicationId);
  if (application.decision === null) throw new UserError(NO_DECISION_MESSAGE);
  const refs = refsOf(application);

  return record(
    inApplication("undo-decision", "application", applicationId, refs),
    async () => {
      await client.orm.public.Application.where({
        id: applicationId,
      }).updateFirst({
        ...NO_DECISION,
        ...toStage(application.stage, "in_phases"),
      });
      return refs;
    },
  );
}

/** Reopens a sent feedback of a phase not yet decided: the phase waits for it again. */
export async function adminReopenFeedback(
  client: AdminClient,
  by: Correction,
  feedbackId: string,
): Promise<SessionRefs & { feedbackId: string }> {
  const record = await startCorrection(client, by);
  const { status, session, refs } = await feedbackRef(client, feedbackId);
  if (status !== "submitted") throw new UserError(NOT_SENT_MESSAGE);
  const phaseStatus = session.applicationPhase.status;
  if (phaseStatus === "advanced" || phaseStatus === "stopped") {
    throw new UserError(PHASE_DECIDED_MESSAGE);
  }

  return record(
    inApplication("reopen-feedback", "sessionFeedback", feedbackId, refs),
    async () => {
      await client.orm.public.SessionFeedback.where({
        id: feedbackId,
      }).updateFirst({ status: "draft", submittedAt: null });
      await refreshPhaseStatus(
        client as DbTransaction,
        refs.applicationPhaseId,
      );
      return refs;
    },
  );
}

export const NOT_EXERCISE_MESSAGE = "Si riapre solo la valutazione di un esercizio";

/**
 * Reopens the final evaluation of a session's exercise: the evaluation goes
 * (the history keeps it) and the panel can complete it again. Refused once
 * the phase is decided.
 */
export async function adminReopenEvaluation(
  client: AdminClient,
  by: Correction,
  evaluationId: string,
): Promise<SessionRefs> {
  const record = await startCorrection(client, by);
  const { exerciseAttempt } = found(
    await client.orm.public.Evaluation.where({ id: evaluationId })
      .select("id")
      .include("exerciseAttempt", (e) =>
        e
          .select("id")
          .include("phaseSession", (s) =>
            s
              .select("id", "applicationPhaseId")
              .include("applicationPhase", (p) => p.with(phaseOfSession)),
          ),
      )
      .first(),
  );
  if (!exerciseAttempt) throw new UserError(NOT_EXERCISE_MESSAGE);
  const session = exerciseAttempt.phaseSession;
  const phaseStatus = session.applicationPhase.status;
  if (phaseStatus === "advanced" || phaseStatus === "stopped") {
    throw new UserError(PHASE_DECIDED_MESSAGE);
  }
  const refs = sessionRefsOf(session.id, session.applicationPhaseId, session.applicationPhase);

  return record(
    inApplication("reopen-evaluation", "evaluation", evaluationId, refs),
    async () => {
      await client.orm.public.Evaluation.where({
        id: evaluationId,
      }).deleteFirst();
      return refs;
    },
  );
}

/**
 * Goes back to an advanced phase: the later phases go with their sessions and
 * feedback (the history keeps them), the phase is decided again.
 */
export async function adminBackToPhase(
  client: AdminClient,
  by: Correction,
  applicationPhaseId: string,
): Promise<ApplicationRefs> {
  const record = await startCorrection(client, by);
  const phase = await applicationPhaseRef(client, applicationPhaseId);
  if (phase.application.decision !== null) {
    throw new UserError(DECISION_STANDS_MESSAGE);
  }
  if (phase.status !== "advanced") throw new UserError(NOT_ADVANCED_MESSAGE);
  const refs = refsOf(phase.application);

  return record(
    inApplication("back-to-phase", "applicationPhase", applicationPhaseId, refs),
    async () => {
      await client.orm.public.ApplicationPhase.where({
        applicationId: refs.applicationId,
      })
        .where((p) =>
          p.positionPhase.some((p) => p.order.gt(phase.positionPhase.order)),
        )
        .deleteAndCount();
      await reopenPhase(client, applicationPhaseId, phase.application);
      return refs;
    },
  );
}
