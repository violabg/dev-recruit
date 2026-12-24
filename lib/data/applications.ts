import { currentResumeFilter } from "@/lib/services/resume-version";
import type { Route } from "next";
import { routes } from "@/lib/routes";
import { fullName } from "@/lib/presentation/person";
import { isPhasePrepared } from "@/lib/utils/phase-readiness";
import { preparationReadiness } from "./phase-readiness";
import { and, or, type CollectionRowOf } from "@prisma/orm-postgres/orm-client";
import { db } from "@/lib/db";
import { containsPattern, countRows } from "@/lib/db-query";
import type {
  ActorType,
  EngagementType,
  PhaseType,
  PositionStatus,
  JsonValue,
} from "@/lib/db-types";
import {
  decisionOutcomeSchema,
  practicalInfoSchema,
  type ApplicationPhaseStatus,
  type ApplicationStage,
  type DecisionOutcomeValue,
  type PhaseOutcome,
  type PracticalInfo,
  type SessionStatus,
  type AdvanceOpinion,
  type ExerciseOutcome,
  parseScoring,
  type AnswerPoints,
  type AnswerProposals,
} from "@/lib/schemas";
import type { FollowUps } from "@/lib/data/follow-ups";
import { readableAnswers, type ReadableAnswer } from "@/lib/utils/exercise-answer";
import { CLOSED_STAGES } from "@/lib/utils/application-stage";
import { canRecordFinalDecision } from "@/lib/utils/application-story";
import {
  applicationFor,
  type ApplicationView,
  type FullApplicationView,
  type Viewer,
} from "@/lib/services/visibility";
import { CacheTags, entityTag } from "@/lib/utils/cache-utils";
import { cacheLife, cacheTag } from "next/cache";
import { nextTurn, type NextTurn, type TurnSession } from "@/lib/utils/next-turn";
import { getUserOptions } from "./users";
import { toPaging, pageMeta, type PageMeta } from "./pagination";

/**
 * Applications data layer. An application has no cache tag of its own: its
 * reads are tagged with the candidate and position collections (and the
 * collections they join), and every application write calls
 * invalidateCandidateCache. No function reads the session or the clock; only
 * the uncached getActionCenterForUser filters by a given user and time.
 */


// ====================
// BOARD AND DETAIL
// ====================

export type ApplicationCard = {
  applicationId: string;
  candidateId: string;
  candidateName: string;
  stage: ApplicationStage;
  currentPhase: {
    applicationPhaseId: string;
    positionPhaseId: string;
    status: ApplicationPhaseStatus;
  } | null;
  finalPending: boolean;
  /** Who acts next, null when the application is closed */
  turn: NextTurn | null;
  doNotContact: boolean;
  createdAt: Date;
};

/** Sessions of a phase as the next turn reads them, most recent first. */
const turnSessions = db.orm.public.PhaseSession.fragment((s) =>
  s
    .select("status")
    .include("interviewers", (i) =>
      i.select("userId").include("user", (u) => u.select("name")),
    )
    .include("feedbacks", (f) =>
      f.where({ status: "submitted" }).select("interviewerId"),
    )
    .orderBy((s) => s.scheduledAt.desc()),
);

function toTurnSession(session: {
  status: SessionStatus;
  interviewers: { userId: string; user: { name: string } }[];
  feedbacks: { interviewerId: string }[];
}): TurnSession {
  return {
    status: session.status,
    interviewers: session.interviewers.map((interviewer) => ({
      id: interviewer.userId,
      name: interviewer.user.name,
    })),
    submittedIds: session.feedbacks.map((feedback) => feedback.interviewerId),
  };
}

// Board and queue both select just the last phase of the position path.
function lastPhaseAdvanced(application: {
  position: { phases: { id: string }[] };
  phases: { positionPhaseId: string; status: ApplicationPhaseStatus }[];
}) {
  return application.position.phases.some((last) =>
    application.phases.some(
      (phase) =>
        phase.positionPhaseId === last.id && phase.status === "advanced",
    ),
  );
}

/** Every application of a position, for the board. */
export async function getApplicationsByPosition(
  positionId: string,
): Promise<ApplicationCard[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(
    CacheTags.CANDIDATES,
    CacheTags.POSITIONS,
    CacheTags.APPLICATION_PHASES,
    CacheTags.PHASE_SESSIONS,
    CacheTags.SESSION_FEEDBACKS,
    entityTag.position(positionId),
  );

  const applications = await db.orm.public.Application.where({ positionId })
    .select("id", "candidateId", "decision", "stage", "createdAt")
    .include("candidate", (c) =>
      c.select("firstName", "lastName", "doNotContact"),
    )
    .include("position", (p) =>
      p
        .select("id")
        .include("owner", (u) => u.select("id", "name"))
        .include("phases", (p) =>
          p
            .select("id")
            .orderBy((p) => p.order.desc())
            .limit(1),
        ),
    )
    .include("phases", (p) =>
      p
        .select("id", "positionPhaseId", "status")
        .include("sessions", (s) => s.with(turnSessions))
        .orderBy((p) => p.positionPhase.order.desc()),
    )
    .orderBy((a) => a.createdAt.desc())
    .all();

  return applications.map((application) => {
    const pending = application.phases.find(
      (phase) => phase.status !== "advanced",
    );
    const current = pending ?? application.phases[0] ?? null;
    const finalPending =
      application.stage === "in_phases" &&
      application.decision === null &&
      lastPhaseAdvanced(application);

    return {
      applicationId: application.id,
      candidateId: application.candidateId,
      candidateName: fullName(application.candidate),
      stage: application.stage,
      currentPhase: current
        ? {
            applicationPhaseId: current.id,
            positionPhaseId: current.positionPhaseId,
            status: current.status,
          }
        : null,
      finalPending,
      turn: nextTurn({
        stage: application.stage,
        owner: application.position.owner,
        currentPhase: pending
          ? {
              status: pending.status,
              sessions: pending.sessions.map(toTurnSession),
            }
          : null,
        finalPending,
        hasPhases: application.position.phases.length > 0,
      }),
      doNotContact: application.candidate.doNotContact,
      createdAt: application.createdAt,
    };
  });
}

export type StoryPhase = {
  applicationPhaseId: string;
  positionPhaseId: string;
  name: string;
  type: PhaseType;
  order: number;
  status: ApplicationPhaseStatus;
  outcome: PhaseOutcome | null;
  reason: string | null;
  reasonId: string | null;
  note: string | null;
  decidedAt: Date | null;
  decidedByName: string | null;
  sessions: {
    id: string;
    status: SessionStatus;
    scheduledAt: Date;
    meetingUrl: string | null;
    interviewers: { userId: string; name: string }[];
    /** Who already sent their feedback: everyone may know it, whatever they read of the feedback */
    submittedBy: string[];
    exerciseOutcomeSummary: ExerciseOutcome[];
    feedbacks: {
      id: string;
      interviewerId: string;
      interviewerName: string;
      submittedAt: Date;
      notes: string | null;
      opinion: AdvanceOpinion | null;
      exerciseOutcome: ExerciseOutcome | null;
      practicalInfo: PracticalInfo | null;
      /** The interviewer's own 0-100 points of the exercise */
      exerciseScore: number | null;
      exerciseScores: AnswerPoints | null;
      /** The AI's proposals the interviewer asked for */
      exerciseProposals: AnswerProposals | null;
      items: { text: string; kind: string; checked: boolean; note: string | null }[];
    }[];
    exerciseAttempt: {
      id: string;
      status: string;
      /** What the candidate answered, the codebase part excluded */
      answers: ReadableAnswer[];
    } | null;
  }[];
  isPrepared: boolean;
};

export type ApplicationDetail = {
  id: string;
  stage: ApplicationStage;
  stageChangedAt: Date;
  createdAt: Date;
  candidate: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    resumeUrl: string | null;
    doNotContact: boolean;
    doNotContactNote: string | null;
  };
  position: {
    id: string;
    title: string;
    engagementType: EngagementType;
    ownerId: string;
    ownerName: string;
    status: PositionStatus;
  };
  triage: {
    reasonId: string | null;
    reason: string | null;
    note: string | null;
    triagedAt: Date | null;
    triagedByName: string | null;
  };
  resumeEvaluation: {
    id: string;
    fitScore: number | null;
    strengths: readonly string[];
    weaknesses: readonly string[];
    evaluation: string | null;
  } | null;
  practicalInfo: PracticalInfo | null;
  phases: StoryPhase[];
  futurePhases: {
    positionPhaseId: string;
    name: string;
    type: PhaseType;
    order: number;
    isPrepared: boolean;
  }[];
  decision: {
    outcome: DecisionOutcomeValue;
    reason: string | null;
    note: string | null;
    salary: number | null;
    contractType: string | null;
    dailyRate: number | null;
    durationMonths: number | null;
    decidedByName: string | null;
    decidedAt: Date | null;
  } | null;
};

const isPrepared = isPhasePrepared;

const parsePracticalInfo = (raw: JsonValue | null): PracticalInfo | null => {
  if (raw === null) return null;
  const parsed = practicalInfoSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
};

/** Everything the application page shows. */
export async function getApplicationDetail(
  id: string,
): Promise<ApplicationDetail | null> {
  "use cache";
  cacheLife("hours");
  // The labels of every reason it shows
  cacheTag(CacheTags.REASONS);

  const application = await db.orm.public.Application.where({ id })
    .select(
      "id",
      "stage",
      "stageChangedAt",
      "createdAt",
      "decision",
      "decisionReasonId",
      "decisionNote",
      "decisionSalary",
      "decisionContractType",
      "decisionDailyRate",
      "decisionDurationMonths",
      "decidedAt",
      "practicalInfo",
      "triageReasonId",
      "triageNote",
      "triagedAt",
      "candidateId",
      "positionId",
    )
    .include("candidate", (c) =>
      c.select(
        "id",
        "firstName",
        "lastName",
        "email",
        "resumeUrl",
        "doNotContact",
        "doNotContactNote",
      ),
    )
    .include("position", (p) =>
      p
        .select("id", "title", "engagementType", "ownerId", "status")
        .include("owner", (u) => u.select("name"))
        .include("phases", (p) =>
          p
            .select("id", "name", "type", "order")
            .include("preparation", (p) => p.with(preparationReadiness))
            .orderBy((p) => p.order.asc()),
        ),
    )
    .include("triageReason", (r) => r.select("label"))
    .include("triager", (u) => u.select("name"))
    .include("decisionReason", (r) => r.select("label"))
    .include("decider", (u) => u.select("name"))
    .include("phases", (p) =>
      p
        .select(
          "id",
          "positionPhaseId",
          "status",
          "outcome",
          "reasonId",
          "note",
          "decidedAt",
        )
        .include("decider", (u) => u.select("name"))
        .include("reason", (r) => r.select("label"))
        .include("positionPhase", (p) =>
          p
            .select("id", "name", "type", "order")
            .include("preparation", (p) => p.with(preparationReadiness)),
        )
        .include("sessions", (s) =>
          s
            .select("id", "status", "scheduledAt", "meetingUrl")
            .include("interviewers", (s) =>
              s.select("userId").include("user", (u) => u.select("name")),
            )
            .include("feedbacks", (s) =>
              s
                .where({ status: "submitted" })
                .select(
                  "id",
                  "submittedAt",
                  "notes",
                  "opinion",
                  "exerciseOutcome",
                  "practicalInfo",
                  "exerciseScore",
                  "exerciseScores",
                  "exerciseProposals",
                  "interviewerId",
                )
                .include("interviewer", (u) => u.select("name"))
                .include("items", (s) =>
                  s
                    .select("text", "kind", "checked", "note")
                    .orderBy((s) => s.order.asc()),
                ),
            )
            .include("exerciseAttempt", (e) =>
              e
                .select("id", "status", "answers")
                .include("exercise", (e) =>
                  e.select("id").include("exerciseQuestions", (e) =>
                    e
                      .select("id")
                      .include("question", (q) =>
                        q.select("id", "type", "question", "options", "language"),
                      )
                      .orderBy((e) => e.order.asc()),
                  ),
                ),
            )
            .orderBy((s) => s.scheduledAt.asc()),
        )
        .orderBy((p) => p.positionPhase.order.asc()),
    )
    .first();

  if (!application) {
    // The undo of a correction can bring it back
    cacheTag(CacheTags.CANDIDATES);
    return null;
  }

  // The candidate covers the phases, the sessions and the feedbacks; the
  // exercise attempts change also from the public page, without the candidate
  const attempts = application.phases.flatMap((phase) =>
    phase.sessions.flatMap((session) => session.exerciseAttempt ?? []),
  );
  cacheTag(
    entityTag.candidate(application.candidateId),
    entityTag.position(application.positionId),
    ...attempts.map(({ id }) => entityTag.exerciseAttempt(id)),
    ...attempts.map(({ exercise }) => entityTag.exercise(exercise.id)),
  );

  const resumeEvaluation = await db.orm.public.Evaluation.where({
    candidateId: application.candidateId,
    positionId: application.positionId,
    exerciseAttemptId: null,
  })
    .with(
      (q) =>
        application.stage === "triage" &&
        q.where(currentResumeFilter(application.candidate.resumeUrl)),
    )
    .select("id", "fitScore", "strengths", "weaknesses", "evaluation")
    .orderBy((e) => e.createdAt.desc())
    .first();

  const reachedPhaseIds = new Set(
    application.phases.map((phase) => phase.positionPhaseId),
  );

  const decision = application.decision
    ? decisionOutcomeSchema.safeParse(application.decision)
    : null;

  const phases: StoryPhase[] = application.phases.map((phase) => ({
    applicationPhaseId: phase.id,
    positionPhaseId: phase.positionPhaseId,
    name: phase.positionPhase.name,
    type: phase.positionPhase.type,
    order: phase.positionPhase.order,
    status: phase.status,
    outcome: phase.outcome,
    reason: phase.reason?.label ?? null,
    reasonId: phase.reasonId,
    note: phase.note,
    decidedAt: phase.decidedAt,
    decidedByName: phase.decider?.name ?? null,
    isPrepared: isPrepared(phase.positionPhase.preparation),
    sessions: phase.sessions.map((session) => ({
      id: session.id,
      status: session.status,
      scheduledAt: session.scheduledAt,
      meetingUrl: session.meetingUrl,
      interviewers: session.interviewers.map((interviewer) => ({
        userId: interviewer.userId,
        name: interviewer.user.name,
      })),
      submittedBy: session.feedbacks.flatMap((feedback) =>
        feedback.submittedAt ? [feedback.interviewerId] : [],
      ),
      exerciseOutcomeSummary: session.feedbacks.flatMap((feedback) =>
        feedback.exerciseOutcome ? [feedback.exerciseOutcome] : [],
      ),
      feedbacks: session.feedbacks.flatMap((feedback) =>
        feedback.submittedAt
          ? [
              {
                id: feedback.id,
                interviewerId: feedback.interviewerId,
                interviewerName: feedback.interviewer.name,
                submittedAt: feedback.submittedAt,
                notes: feedback.notes,
                opinion: feedback.opinion,
                exerciseOutcome: feedback.exerciseOutcome,
                practicalInfo: parsePracticalInfo(feedback.practicalInfo),
                exerciseScore: feedback.exerciseScore,
                ...parseScoring(feedback),
                items: feedback.items,
              },
            ]
          : [],
      ),
      exerciseAttempt: session.exerciseAttempt
        ? {
            id: session.exerciseAttempt.id,
            status: session.exerciseAttempt.status,
            answers: readableAnswers(
              session.exerciseAttempt.exercise.exerciseQuestions.map(
                ({ question }) => question,
              ),
              session.exerciseAttempt.answers,
            ),
          }
        : null,
    })),
  }));

  return {
    id: application.id,
    stage: application.stage,
    stageChangedAt: application.stageChangedAt,
    createdAt: application.createdAt,
    candidate: application.candidate,
    position: {
      id: application.position.id,
      title: application.position.title,
      engagementType: application.position.engagementType,
      ownerId: application.position.ownerId,
      ownerName: application.position.owner.name,
      status: application.position.status,
    },
    triage: {
      reasonId: application.triageReasonId,
      reason: application.triageReason?.label ?? null,
      note: application.triageNote,
      triagedAt: application.triagedAt,
      triagedByName: application.triager?.name ?? null,
    },
    resumeEvaluation,
    practicalInfo: parsePracticalInfo(application.practicalInfo),
    phases,
    futurePhases: application.position.phases
      .filter((phase) => !reachedPhaseIds.has(phase.id))
      .map((phase) => ({
        positionPhaseId: phase.id,
        name: phase.name,
        type: phase.type,
        order: phase.order,
        isPrepared: isPrepared(phase.preparation),
      })),
    decision:
      decision?.success
        ? {
            outcome: decision.data,
            reason: application.decisionReason?.label ?? null,
            note: application.decisionNote,
            salary: application.decisionSalary,
            contractType: application.decisionContractType,
            dailyRate: application.decisionDailyRate,
            durationMonths: application.decisionDurationMonths,
            decidedByName: application.decider?.name ?? null,
            decidedAt: application.decidedAt,
          }
        : null,
  };
}

/**
 * The application detail the final decision page shows, with whether the
 * decision can be recorded now (last phase advanced, nothing recorded yet).
 */
export async function getFinalDecisionPage(
  applicationId: string,
): Promise<(ApplicationDetail & { canDecide: boolean }) | null> {
  "use cache";
  cacheLife("hours");
  // The tags of the detail apply here too
  const detail = await getApplicationDetail(applicationId);
  if (!detail) return null;

  return { ...detail, canDecide: canRecordFinalDecision(detail) };
}

/** The application as the viewer may read it; uncached over the cached detail. */
export async function getApplicationFor(
  id: string,
  viewer: Viewer,
): Promise<ApplicationView | null> {
  return applicationFor(await getApplicationDetail(id), viewer);
}

/** The final decision page as the viewer may read it. */
export async function getFinalDecisionFor(
  applicationId: string,
  viewer: Viewer,
): Promise<(FullApplicationView & { canDecide: boolean }) | null> {
  const page = await getFinalDecisionPage(applicationId);
  const view = applicationFor(page, viewer);
  // An interviewer reads nothing of the final decision
  if (!page || !view || view.access === "interviewer") return null;
  return { ...view, canDecide: page.canDecide };
}

// ====================
// FILTERED LIST
// ====================

export type ApplicationListItem = {
  id: string;
  stage: ApplicationStage;
  stageChangedAt: Date;
  candidate: { id: string; firstName: string; lastName: string; email: string };
  position: { id: string; title: string; owner: { name: string } };
};

export type FetchApplicationsParams = {
  search?: string;
  stage?: ApplicationStage | "all";
  /** "all" or a position id */
  positionId?: string;
  page?: number;
  pageSize?: number;
};

export type PaginatedApplications = PageMeta & {
  applications: ApplicationListItem[];
};

/** Filtered, paginated list of applications */
export async function getFilteredApplications(
  params?: FetchApplicationsParams,
): Promise<PaginatedApplications> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.CANDIDATES, CacheTags.POSITIONS);

  const {
    search = "",
    stage = "all",
    positionId = "all",
    page,
    pageSize,
  } = params ?? {};

  const paging = toPaging(page, pageSize);
  const searchTerm = search.trim();

  const matching = db.orm.public.Application.with(
    (q) => stage !== "all" && q.where({ stage }),
  )
    .with((q) => positionId !== "all" && q.where({ positionId }))
    .with(
      (q) =>
        searchTerm &&
        q.where((a) =>
          a.candidate.some((c) =>
            or(
              c.firstName.ilike(containsPattern(searchTerm)),
              c.lastName.ilike(containsPattern(searchTerm)),
              c.email.ilike(containsPattern(searchTerm)),
            ),
          ),
        ),
    );

  const [applications, totalCount] = await Promise.all([
    matching
      .select("id", "stage", "stageChangedAt")
      .include("candidate", (c) =>
        c.select("id", "firstName", "lastName", "email"),
      )
      .include("position", (p) =>
        p.select("id", "title").include("owner", (u) => u.select("name")),
      )
      .orderBy((a) => a.stageChangedAt.desc())
      .offset(paging.skip)
      .limit(paging.take)
      .all(),
    countRows(matching),
  ]);

  return {
    applications,
    ...pageMeta(totalCount, paging),
  };
}

// ====================
// "LE MIE AZIONI"
// ====================

export type ActionCenterData = {
  triage: {
    applicationId: string;
    positionId: string;
    ownerId: string;
    candidateName: string;
    positionTitle: string;
    createdAt: Date;
  }[];
  readyForDecision: {
    applicationId: string;
    applicationPhaseId: string;
    positionId: string;
    ownerId: string;
    candidateName: string;
    positionTitle: string;
    phaseName: string;
  }[];
  withoutSession: {
    applicationId: string;
    applicationPhaseId: string;
    positionId: string;
    ownerId: string;
    candidateName: string;
    positionTitle: string;
    phaseName: string;
    isPrepared: boolean;
  }[];
  phasesToPrepare: {
    positionId: string;
    positionPhaseId: string;
    ownerId: string;
    positionTitle: string;
    phaseName: string;
  }[];
  finalDecisions: {
    applicationId: string;
    positionId: string;
    ownerId: string;
    candidateName: string;
    positionTitle: string;
  }[];
  upcomingSessions: {
    sessionId: string;
    applicationId: string;
    interviewerIds: string[];
    candidateName: string;
    positionTitle: string;
    phaseName: string;
    scheduledAt: Date;
    status: SessionStatus;
  }[];
  feedbackToWrite: {
    sessionId: string;
    applicationId: string;
    interviewerId: string;
    candidateName: string;
    positionTitle: string;
    phaseName: string;
    scheduledAt: Date;
  }[];
  /**
   * Completed sessions on the responsible's positions still waiting for at
   * least one interviewer's feedback. Populated for owners in
   * getActionCenterForUser, never included in waitingApplicationIds.
   */
  waitingForFeedback?: {
    sessionId: string;
    applicationId: string;
    positionId: string;
    ownerId: string;
    candidateName: string;
    positionTitle: string;
    phaseName: string;
    scheduledAt: Date;
    endedAt: Date | null;
    totalInterviewers: number;
    submittedCount: number;
    missingInterviewers: { id: string; name: string }[];
  }[];
} & Partial<FollowUps>;

type ApplicationRow = {
  id: string;
  positionId: string;
  candidate: { firstName: string; lastName: string };
  position: { ownerId: string; title: string };
};

const toActionRow = (application: ApplicationRow) => ({
  applicationId: application.id,
  positionId: application.positionId,
  ownerId: application.position.ownerId,
  candidateName: fullName(application.candidate),
  positionTitle: application.position.title,
});

/**
 * Data of the home "Le mie azioni". Short-lived. The per-user filter is
 * decided by getActionCenterForUser, outside the cache.
 */
export async function getActionCenterData(): Promise<ActionCenterData> {
  "use cache";
  cacheLife("minutes");
  cacheTag(
    CacheTags.CANDIDATES,
    CacheTags.POSITIONS,
    CacheTags.POSITION_PHASES,
    CacheTags.PHASE_PREPARATIONS,
    CacheTags.APPLICATION_PHASES,
    CacheTags.PHASE_SESSIONS,
    CacheTags.SESSION_FEEDBACKS,
  );

  const [
    triageApplications,
    readyPhases,
    phasesWithoutSession,
    positions,
    openApplications,
    finalDecisionApplications,
    sessions,
    completedSessions,
  ] = await Promise.all([
    db.orm.public.Application.where({ stage: "triage" })
      .select("id", "positionId", "createdAt")
      .include("candidate", (c) => c.select("firstName", "lastName"))
      .include("position", (p) => p.select("ownerId", "title"))
      .orderBy((a) => a.createdAt.asc())
      .all(),
    db.orm.public.ApplicationPhase.where({ status: "awaiting_decision" })
      .where((p) => p.application.some({ stage: "in_phases" }))
      .select("id")
      .include("application", (a) =>
        a
          .select("id", "positionId")
          .include("candidate", (c) => c.select("firstName", "lastName"))
          .include("position", (p) => p.select("ownerId", "title")),
      )
      .include("positionPhase", (p) => p.select("name"))
      .all(),
    db.orm.public.ApplicationPhase.where({ status: "pending" })
      .where((p) => p.application.some({ stage: "in_phases" }))
      .where((p) =>
        p.sessions.none((s) => s.status.in(["scheduled", "in_progress"])),
      )
      .select("id")
      .include("application", (a) =>
        a
          .select("id", "positionId")
          .include("candidate", (c) => c.select("firstName", "lastName"))
          .include("position", (p) => p.select("ownerId", "title")),
      )
      .include("positionPhase", (p) =>
        p
          .select("name")
          .include("preparation", (p) => p.with(preparationReadiness)),
      )
      .all(),
    db.orm.public.Position.where((p) => p.status.neq("closed"))
      .select("id", "title", "ownerId")
      .include("phases", (p) =>
        p
          .select("id", "name", "order")
          .include("preparation", (p) => p.with(preparationReadiness))
          .orderBy((p) => p.order.asc()),
      )
      .orderBy((p) => p.title.asc())
      .all(),
    db.orm.public.Application.where((a) => a.stage.notIn([...CLOSED_STAGES]))
      .select("positionId", "stage")
      .include("phases", (p) =>
        p.select("status").include("positionPhase", (p) => p.select("order")),
      )
      .all(),
    db.orm.public.Application.where({ stage: "in_phases", decision: null })
      .select("id", "positionId")
      .include("candidate", (c) => c.select("firstName", "lastName"))
      .include("position", (p) =>
        p.select("ownerId", "title").include("phases", (p) =>
          p
            .select("id")
            .orderBy((p) => p.order.desc())
            .limit(1),
        ),
      )
      .include("phases", (p) => p.select("positionPhaseId", "status"))
      .all(),
    // A decided phase has no session to hold, even one an admin set back
    db.orm.public.PhaseSession.where((s) =>
      s.status.in(["scheduled", "in_progress"]),
    )
      .where((s) =>
        s.applicationPhase.some((p) =>
          and(
            p.status.notIn(["advanced", "stopped"]),
            p.application.some((a) => a.stage.notIn([...CLOSED_STAGES])),
          ),
        ),
      )
      .select("id", "status", "scheduledAt")
      .include("interviewers", (s) => s.select("userId"))
      .include("applicationPhase", (p) =>
        p
          .select("applicationId")
          .include("positionPhase", (p) => p.select("name"))
          .include("application", (a) =>
            a
              .select("id")
              .include("candidate", (c) => c.select("firstName", "lastName"))
              .include("position", (p) => p.select("title")),
          ),
      )
      .orderBy((s) => s.scheduledAt.asc())
      .all(),
    db.orm.public.PhaseSession.where((s) =>
      s.status.in(["in_progress", "completed"]),
    )
      .where((s) =>
        s.applicationPhase.some((p) =>
          and(
            p.status.notIn(["advanced", "stopped"]),
            p.application.some((a) => a.stage.notIn([...CLOSED_STAGES])),
          ),
        ),
      )
      .select("id", "scheduledAt")
      .include("interviewers", (s) => s.select("userId"))
      .include("feedbacks", (s) => s.select("interviewerId", "status"))
      .include("applicationPhase", (p) =>
        p
          .select("applicationId")
          .include("positionPhase", (p) => p.select("name"))
          .include("application", (a) =>
            a
              .select("id")
              .include("candidate", (c) => c.select("firstName", "lastName"))
              .include("position", (p) => p.select("title")),
          ),
      )
      .orderBy((s) => s.scheduledAt.asc())
      .all(),
  ]);

  // Phase order is unique within a position. A gap in the numbering
  // does not change which phase follows the current one.
  const byPosition = Map.groupBy(openApplications, (app) => app.positionId);
  const phasesToPrepare = positions.flatMap((position) => {
    const currentOrders = new Set<number>();
    const prepareAfter = new Set<number>();
    let triage = false;
    for (const app of byPosition.get(position.id) ?? []) {
      if (app.stage === "triage") {
        triage = true;
        continue;
      }
      const ordered = app.phases.sort(
        (a, b) => a.positionPhase.order - b.positionPhase.order,
      );
      const current =
        ordered.find((phase) => phase.status !== "advanced") ?? ordered.at(-1);
      if (!current || current.status === "stopped") continue;
      prepareAfter.add(current.positionPhase.order);
      if (current.status !== "advanced") {
        currentOrders.add(current.positionPhase.order);
      }
    }

    return position.phases.flatMap((phase, index) => {
      if (isPhasePrepared(phase.preparation)) return [];
      const previous = position.phases[index - 1];
      const needsPreparation =
        currentOrders.has(phase.order) ||
        (previous ? prepareAfter.has(previous.order) : triage);

      return needsPreparation
        ? [
            {
              positionId: position.id,
              positionPhaseId: phase.id,
              ownerId: position.ownerId,
              positionTitle: position.title,
              phaseName: phase.name,
            },
          ]
        : [];
    });
  });

  const finalDecisions = finalDecisionApplications
    .filter(lastPhaseAdvanced)
    .map(toActionRow);

  return {
    triage: triageApplications.map((application) => ({
      ...toActionRow(application),
      createdAt: application.createdAt,
    })),
    readyForDecision: readyPhases.map((phase) => ({
      ...toActionRow(phase.application),
      applicationPhaseId: phase.id,
      phaseName: phase.positionPhase.name,
    })),
    withoutSession: phasesWithoutSession.map((phase) => ({
      ...toActionRow(phase.application),
      applicationPhaseId: phase.id,
      phaseName: phase.positionPhase.name,
      isPrepared: isPhasePrepared(phase.positionPhase.preparation),
    })),
    phasesToPrepare,
    finalDecisions,
    upcomingSessions: sessions.map((session) => ({
      sessionId: session.id,
      applicationId: session.applicationPhase.applicationId,
      interviewerIds: session.interviewers.map(
        (interviewer) => interviewer.userId,
      ),
      candidateName: fullName(session.applicationPhase.application.candidate),
      positionTitle: session.applicationPhase.application.position.title,
      phaseName: session.applicationPhase.positionPhase.name,
      scheduledAt: session.scheduledAt,
      status: session.status,
    })),
    feedbackToWrite: completedSessions.flatMap((session) => {
      const submitted = new Set(
        session.feedbacks
          .filter((feedback) => feedback.status === "submitted")
          .map((feedback) => feedback.interviewerId),
      );
      return session.interviewers
        .filter((interviewer) => !submitted.has(interviewer.userId))
        .map((interviewer) => ({
          sessionId: session.id,
          applicationId: session.applicationPhase.applicationId,
          interviewerId: interviewer.userId,
          candidateName: fullName(
            session.applicationPhase.application.candidate,
          ),
          positionTitle: session.applicationPhase.application.position.title,
          phaseName: session.applicationPhase.positionPhase.name,
          scheduledAt: session.scheduledAt,
        }));
    }),
  };
}

export interface ActionCenterForUser {
  data: ActionCenterData;
  actor: ActorType;
}

/**
 * Only default interviewers prepare a shared phase. Session membership
 * grants session work independently. This user-specific read is uncached.
 */
export async function getInterviewerPhasesToPrepare(
  userId: string,
): Promise<ActionCenterData["phasesToPrepare"]> {
  const phases = await db.orm.public.PositionPhase.where((p) =>
    p.position.some((p) => p.status.neq("closed")),
  )
    .where((p) => p.preparation.some((p) => p.interviewers.some({ userId })))
    .select("id", "name")
    .include("position", (p) => p.select("id", "title", "ownerId"))
    .include("preparation", (p) => p.with(preparationReadiness))
    .all();

  return phases
    .filter((phase) => !isPhasePrepared(phase.preparation))
    .map((phase) => ({
      positionId: phase.position.id,
      positionPhaseId: phase.id,
      ownerId: phase.position.ownerId,
      positionTitle: phase.position.title,
      phaseName: phase.name,
    }));
}

/**
 * Completed sessions on positions owned by `ownerId` whose undecided phase is
 * still waiting on at least one colleague's feedback. Sessions where only the
 * owner themselves owes feedback stay in their own `feedbackToWrite` queue.
 * Not cached: depends on the user.
 */
export async function getOwnerWaitingForFeedback(
  ownerId: string,
): Promise<NonNullable<ActionCenterData["waitingForFeedback"]>> {
  const sessions =
    (await db.orm.public.PhaseSession.where({ status: "completed" })
      .where((s) =>
        s.applicationPhase.some((p) =>
          and(
            p.status.notIn(["advanced", "stopped"]),
            p.application.some((a) =>
              and(
                a.stage.notIn([...CLOSED_STAGES]),
                a.position.some({ ownerId }),
              ),
            ),
          ),
        ),
      )
      .select("id", "scheduledAt", "endedAt")
      .include("interviewers", (s) =>
        s.select("userId").include("user", (u) => u.select("name")),
      )
      .include("feedbacks", (s) => s.select("interviewerId", "status"))
      .include("applicationPhase", (p) =>
        p
          .select("applicationId")
          .include("positionPhase", (p) => p.select("name"))
          .include("application", (a) =>
            a
              .select("positionId")
              .include("candidate", (c) => c.select("firstName", "lastName"))
              .include("position", (p) => p.select("ownerId", "title")),
          ),
      )
      .orderBy((s) => s.scheduledAt.asc())
      .all()) ?? [];

  return sessions.flatMap((session) => {
    const submitted = new Set(
      session.feedbacks
        .filter((feedback) => feedback.status === "submitted")
        .map((feedback) => feedback.interviewerId),
    );
    const missingInterviewers = session.interviewers
      .filter((interviewer) => !submitted.has(interviewer.userId))
      .map((interviewer) => ({
        id: interviewer.userId,
        name: interviewer.user.name,
      }));

    if (
      missingInterviewers.length === 0 ||
      missingInterviewers.every((person) => person.id === ownerId)
    ) {
      return [];
    }

    return [
      {
        sessionId: session.id,
        applicationId: session.applicationPhase.applicationId,
        positionId: session.applicationPhase.application.positionId,
        ownerId: session.applicationPhase.application.position.ownerId,
        candidateName: fullName(
          session.applicationPhase.application.candidate,
        ),
        positionTitle: session.applicationPhase.application.position.title,
        phaseName: session.applicationPhase.positionPhase.name,
        scheduledAt: session.scheduledAt,
        endedAt: session.endedAt,
        totalInterviewers: session.interviewers.length,
        submittedCount: session.interviewers.length - missingInterviewers.length,
        missingInterviewers,
      },
    ];
  });
}

/**
 * "Le mie azioni" of one user, used by the dashboard and assistant. Not
 * cached: it filters the cached getActionCenterData in memory with the given
 * user. Owner rows are the user's positions; interviewer rows are all pending
 * sessions they take part in, in-progress first then soonest first.
 */
export async function getActionCenterForUser(
  user: { id: string; actor: ActorType },
  options?: { now?: Date },
): Promise<ActionCenterForUser> {
  void options;
  const isInterviewer = user.actor === "interviewer";
  const [data, waitingForFeedback] = await Promise.all([
    getActionCenterData(),
    isInterviewer ? Promise.resolve([]) : getOwnerWaitingForFeedback(user.id),
  ]);
  const isMine = (row: { ownerId: string }) => row.ownerId === user.id;

  // The query already returns chronological order. Keep it within each group.
  const live: ActionCenterData["upcomingSessions"] = [];
  const scheduled: ActionCenterData["upcomingSessions"] = [];
  for (const row of data.upcomingSessions) {
    if (!row.interviewerIds.includes(user.id)) continue;
    (row.status === "in_progress" ? live : scheduled).push(row);
  }
  const upcomingSessions = live.concat(scheduled);
  const feedbackToWrite = data.feedbackToWrite.filter(
    (row) => row.interviewerId === user.id,
  );

  if (isInterviewer) {
    const phasesToPrepare = await getInterviewerPhasesToPrepare(user.id);

    return {
      actor: user.actor,
      data: {
        triage: [],
        readyForDecision: [],
        withoutSession: [],
        phasesToPrepare,
        finalDecisions: [],
        waitingForFeedback,
        upcomingSessions,
        feedbackToWrite,
      },
    };
  }

  return {
    actor: user.actor,
    data: {
      triage: data.triage.filter(isMine),
      readyForDecision: data.readyForDecision.filter(isMine),
      withoutSession: data.withoutSession.filter(isMine),
      phasesToPrepare: data.phasesToPrepare.filter(isMine),
      finalDecisions: data.finalDecisions.filter(isMine),
      waitingForFeedback,
      upcomingSessions,
      feedbackToWrite,
    },
  };
}

/** Ids of the applications that wait for the current user, for "Tocca a te" */
export function waitingApplicationIds(result: ActionCenterForUser): Set<string> {
  return new Set([
    ...result.data.triage.map((row) => row.applicationId),
    ...result.data.readyForDecision.map((row) => row.applicationId),
    ...result.data.withoutSession.map((row) => row.applicationId),
    ...result.data.finalDecisions.map((row) => row.applicationId),
    ...result.data.upcomingSessions.map((row) => row.applicationId),
    ...result.data.feedbackToWrite.map((row) => row.applicationId),
  ]);
}

/** Position ids a candidate already applied to, for the "another position" picker. */
export async function getCandidateApplicationPositionIds(
  candidateId: string,
): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(entityTag.candidate(candidateId));

  const rows = await db.orm.public.Application.where({ candidateId })
    .select("positionId")
    .all();

  return rows.map((row) => row.positionId);
}

/** Ids of the most recent applications, for generateStaticParams */
export async function getRecentApplicationIds(limit = 100): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.CANDIDATES);

  const applications = await db.orm.public.Application.select("id")
    .orderBy((a) => a.createdAt.desc())
    .limit(limit)
    .all();

  return applications.map((application) => application.id);
}

// ====================
// ADMIN READS: DECISIONS
// ====================

export type DecidedApplicationItem = {
  id: string;
  candidateName: string;
  positionTitle: string;
  decision: string;
  decidedAt: Date | null;
  decidedByName: string | null;
};

const decidedApplication = db.orm.public.Application.fragment((a) =>
  a
    .select("id", "decision", "decidedAt")
    .include("candidate", (c) => c.select("firstName", "lastName"))
    .include("position", (p) => p.select("title"))
    .include("decider", (u) => u.select("name")),
);

type DecidedApplicationRow = CollectionRowOf<
  ReturnType<typeof decidedApplication>
>;

function toDecidedApplicationItem(
  row: DecidedApplicationRow,
): DecidedApplicationItem {
  return {
    id: row.id,
    candidateName: fullName(row.candidate),
    positionTitle: row.position.title,
    decision: row.decision ?? "",
    decidedAt: row.decidedAt,
    decidedByName: row.decider?.name ?? null,
  };
}

/**
 * Paginated applications with a recorded final decision, most recent first:
 * the admin decisions list.
 * Tagged candidates and positions: a decision writes through
 * invalidateCandidateCache.
 */
export async function getDecidedApplications(params?: {
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<PageMeta & {
  applications: DecidedApplicationItem[];
}> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.CANDIDATES, CacheTags.POSITIONS);

  const { search, page, pageSize } = params ?? {};
  const paging = toPaging(page, pageSize);
  const searchTerm = search?.trim();

  const matching = db.orm.public.Application.where((a) =>
    a.decision.isNotNull(),
  ).with(
    (q) =>
      searchTerm &&
      q.where((a) =>
        or(
          a.candidate.some((c) =>
            or(
              c.firstName.ilike(containsPattern(searchTerm)),
              c.lastName.ilike(containsPattern(searchTerm)),
            ),
          ),
          a.position.some((p) => p.title.ilike(containsPattern(searchTerm))),
        ),
      ),
  );

  const [rows, totalCount] = await Promise.all([
    matching
      .with(decidedApplication)
      .orderBy((a) => a.decidedAt.desc())
      .offset(paging.skip)
      .limit(paging.take)
      .all(),
    countRows(matching),
  ]);

  return {
    applications: rows
      .filter((row) => row.decision !== null)
      .map(toDecidedApplicationItem),
    ...pageMeta(totalCount, paging),
  };
}

export type AdminDecisionDetail = DecidedApplicationItem & {
  decisionReasonId: string | null;
  decisionNote: string | null;
  decisionSalary: number | null;
  decisionContractType: string | null;
  decisionDailyRate: number | null;
  decisionDurationMonths: number | null;
};

/**
 * One recorded decision with its new fields, or null when the application is
 * missing or has no decision.
 * Tagged candidates and positions: a decision write expires them.
 */
export async function getAdminDecisionDetail(
  applicationId: string,
): Promise<AdminDecisionDetail | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.CANDIDATES, CacheTags.POSITIONS);

  const row = await db.orm.public.Application.where({ id: applicationId })
    .with(decidedApplication)
    .select(
      "id",
      "decision",
      "decidedAt",
      "decisionReasonId",
      "decisionNote",
      "decisionSalary",
      "decisionContractType",
      "decisionDailyRate",
      "decisionDurationMonths",
    )
    .first();

  if (!row || row.decision === null) return null;

  return {
    ...toDecidedApplicationItem(row),
    decisionReasonId: row.decisionReasonId,
    decisionNote: row.decisionNote,
    decisionSalary: row.decisionSalary,
    decisionContractType: row.decisionContractType,
    decisionDailyRate: row.decisionDailyRate,
    decisionDurationMonths: row.decisionDurationMonths,
  };
}

// ====================
// ADMIN: PENDING WORK OF EVERYONE
// ====================

export type PendingWorkRow = {
  key: string;
  href: Route;
  candidateName: string;
  positionTitle: string;
  /** Who the work waits for */
  who: string;
  /** What they have to do */
  action: string;
  /** Since when, when known (triage: arrival; feedback: session date) */
  since: Date | null;
};

/**
 * Everything waiting for someone, across every position: the "Le mie azioni"
 * queues of all responsibles and interviewers, with who has to act. The
 * Amministratore's overview; not filtered by user.
 */
export async function getPendingWorkOverview(): Promise<PendingWorkRow[]> {
  const [data, users] = await Promise.all([
    getActionCenterData(),
    getUserOptions(),
  ]);
  const nameOf = new Map(users.map((user) => [user.id, user.name]));
  const name = (id: string) => nameOf.get(id) ?? "Utente non disponibile";

  const rows: PendingWorkRow[] = [
    ...data.triage.map((row) => ({
      key: `triage-${row.applicationId}`,
      href: routes.application(row.applicationId),
      candidateName: row.candidateName,
      positionTitle: row.positionTitle,
      who: name(row.ownerId),
      action: "Triage",
      since: row.createdAt,
    })),
    ...data.withoutSession.map((row) => ({
      key: `session-${row.applicationPhaseId}`,
      href: routes.application(row.applicationId),
      candidateName: row.candidateName,
      positionTitle: row.positionTitle,
      who: name(row.ownerId),
      action: `Pianificare la sessione · ${row.phaseName}`,
      since: null,
    })),
    ...data.feedbackToWrite.map((row) => ({
      key: `feedback-${row.sessionId}-${row.interviewerId}`,
      href: routes.session(row.sessionId),
      candidateName: row.candidateName,
      positionTitle: row.positionTitle,
      who: name(row.interviewerId),
      action: `Riscontro · ${row.phaseName}`,
      since: row.scheduledAt,
    })),
    ...data.readyForDecision.map((row) => ({
      key: `decision-${row.applicationPhaseId}`,
      href: routes.application(row.applicationId),
      candidateName: row.candidateName,
      positionTitle: row.positionTitle,
      who: name(row.ownerId),
      action: `Avanti o stop · ${row.phaseName}`,
      since: null,
    })),
    ...data.finalDecisions.map((row) => ({
      key: `final-${row.applicationId}`,
      href: routes.applicationDecision(row.applicationId),
      candidateName: row.candidateName,
      positionTitle: row.positionTitle,
      who: name(row.ownerId),
      action: "Decisione finale",
      since: null,
    })),
  ];

  // Grouped by person; the oldest known wait first inside each person
  return rows.sort(
    (a, b) =>
      a.who.localeCompare(b.who, "it") ||
      (a.since?.getTime() ?? Infinity) - (b.since?.getTime() ?? Infinity),
  );
}
