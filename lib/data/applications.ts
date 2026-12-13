import { currentResumeFilter } from "@/lib/services/resume-version";
import type { Route } from "next";
import { routes } from "@/lib/routes";
import { fullName } from "@/lib/presentation/person";
import {
  isPhasePrepared,
  preparationReadinessSelect,
} from "@/lib/utils/phase-readiness";
import prisma from "@/lib/prisma";
import { Prisma } from "@/lib/prisma/client";
import type {
  ActorType,
  EngagementType,
  PhaseType,
  PositionStatus,
} from "@/lib/prisma/client";
import {
  decisionOutcomeSchema,
  practicalInfoSchema,
  type ApplicationPhaseStatus,
  type ApplicationStage,
  type DecisionOutcomeValue,
  type PhaseOutcome,
  type PracticalInfo,
  type SessionStatus,
  type ExerciseOutcome,
} from "@/lib/schemas";
import { CLOSED_STAGES } from "@/lib/utils/application-stage";
import { canRecordFinalDecision } from "@/lib/utils/application-story";
import {
  applicationFor,
  type ApplicationView,
  type FullApplicationView,
  type Viewer,
} from "@/lib/services/visibility";
import { ACTIVE_SESSION_STATUSES } from "@/lib/schemas/session";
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
const turnSessionsSelect = {
  orderBy: { scheduledAt: "desc" },
  select: {
    status: true,
    interviewers: {
      select: { userId: true, user: { select: { name: true } } },
    },
    feedbacks: {
      where: { status: "submitted" },
      select: { interviewerId: true },
    },
  },
} satisfies Prisma.ApplicationPhase$sessionsArgs;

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

  const applications = await prisma.application.findMany({
    where: { positionId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      candidateId: true,
      stage: true,
      createdAt: true,
      candidate: {
        select: { firstName: true, lastName: true, doNotContact: true },
      },
      position: {
        select: {
          owner: { select: { id: true, name: true } },
          _count: { select: { phases: true } },
        },
      },
      phases: {
        orderBy: { positionPhase: { order: "desc" } },
        select: {
          id: true,
          positionPhaseId: true,
          status: true,
          sessions: turnSessionsSelect,
        },
      },
    },
  });

  return applications.map((application) => {
    const pending = application.phases.find(
      (phase) => phase.status !== "advanced",
    );
    const current = pending ?? application.phases[0] ?? null;
    const finalPending =
      application.stage === "in_phases" &&
      application.phases.length > 0 &&
      pending === undefined;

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
        currentPhase: current
          ? {
              status: current.status,
              sessions: current.sessions.map(toTurnSession),
            }
          : null,
        finalPending,
        hasPhases: application.position._count.phases > 0,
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
      exerciseOutcome: ExerciseOutcome | null;
      practicalInfo: PracticalInfo | null;
      /** The interviewer's own 0-100 points of the exercise */
      exerciseScore: number | null;
      items: { text: string; kind: string; checked: boolean; note: string | null }[];
    }[];
    exerciseAttempt: {
      id: string;
      status: string;
      exerciseScore: number | null;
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
    strengths: string[];
    weaknesses: string[];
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

const parsePracticalInfo = (raw: Prisma.JsonValue | null): PracticalInfo | null => {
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
  cacheTag(
    CacheTags.CANDIDATES,
    CacheTags.POSITIONS,
    CacheTags.POSITION_PHASES,
    CacheTags.PHASE_PREPARATIONS,
    CacheTags.APPLICATION_PHASES,
    CacheTags.PHASE_SESSIONS,
    CacheTags.SESSION_FEEDBACKS,
    CacheTags.EXERCISE_ATTEMPTS,
    CacheTags.EVALUATIONS,
    CacheTags.REASONS,
  );

  const application = await prisma.application.findUnique({
    where: { id },
    select: {
      id: true,
      stage: true,
      stageChangedAt: true,
      createdAt: true,
      decision: true,
      decisionReasonId: true,
      decisionNote: true,
      decisionSalary: true,
      decisionContractType: true,
      decisionDailyRate: true,
      decisionDurationMonths: true,
      decidedAt: true,
      practicalInfo: true,
      triageReasonId: true,
      triageNote: true,
      triagedAt: true,
      candidateId: true,
      positionId: true,
      candidate: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          resumeUrl: true,
          doNotContact: true,
          doNotContactNote: true,
        },
      },
      position: {
        select: {
          id: true,
          title: true,
          engagementType: true,
          ownerId: true,
          status: true,
          owner: { select: { name: true } },
          phases: {
            orderBy: { order: "asc" },
            select: {
              id: true,
              name: true,
              type: true,
              order: true,
              preparation: preparationReadinessSelect,
            },
          },
        },
      },
      triageReason: { select: { label: true } },
      triager: { select: { name: true } },
      decisionReason: { select: { label: true } },
      decider: { select: { name: true } },
      phases: {
        orderBy: { positionPhase: { order: "asc" } },
        select: {
          id: true,
          positionPhaseId: true,
          status: true,
          outcome: true,
          reasonId: true,
          note: true,
          decidedAt: true,
          decider: { select: { name: true } },
          reason: { select: { label: true } },
          positionPhase: {
            select: {
              id: true,
              name: true,
              type: true,
              order: true,
              preparation: preparationReadinessSelect,
            },
          },
          sessions: {
            orderBy: { scheduledAt: "asc" },
            select: {
              id: true,
              status: true,
              scheduledAt: true,
              meetingUrl: true,
              interviewers: {
                select: { userId: true, user: { select: { name: true } } },
              },
              feedbacks: {
                where: { status: "submitted" },
                select: {
                  id: true,
                  submittedAt: true,
                  notes: true,
                  exerciseOutcome: true,
                  practicalInfo: true,
                  exerciseScore: true,
                  interviewerId: true,
                  interviewer: { select: { name: true } },
                  items: {
                    orderBy: { order: "asc" },
                    select: {
                      text: true,
                      kind: true,
                      checked: true,
                      note: true,
                    },
                  },
                },
              },
              exerciseAttempt: {
                select: {
                  id: true,
                  status: true,
                  evaluation: { select: { exerciseScore: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!application) {
    return null;
  }

  cacheTag(
    entityTag.candidate(application.candidateId),
    entityTag.position(application.positionId),
  );

  const resumeEvaluation = await prisma.evaluation.findFirst({
    orderBy: { createdAt: "desc" },
    where: {
      ...(application.stage === "triage" ? currentResumeFilter(application.candidate.resumeUrl) : {}),
      candidateId: application.candidateId,
      positionId: application.positionId,
      exerciseAttemptId: null,
    },
    select: {
      id: true,
      fitScore: true,
      strengths: true,
      weaknesses: true,
      evaluation: true,
    },
  });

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
                exerciseOutcome: feedback.exerciseOutcome,
                practicalInfo: parsePracticalInfo(feedback.practicalInfo),
                exerciseScore: feedback.exerciseScore,
                items: feedback.items,
              },
            ]
          : [],
      ),
      exerciseAttempt: session.exerciseAttempt
        ? {
            id: session.exerciseAttempt.id,
            status: session.exerciseAttempt.status,
            exerciseScore: session.exerciseAttempt.evaluation?.exerciseScore ?? null,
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
  cacheTag(
    CacheTags.CANDIDATES,
    CacheTags.POSITIONS,
    CacheTags.POSITION_PHASES,
    CacheTags.PHASE_PREPARATIONS,
    CacheTags.APPLICATION_PHASES,
    CacheTags.PHASE_SESSIONS,
    CacheTags.SESSION_FEEDBACKS,
    CacheTags.EXERCISE_ATTEMPTS,
    CacheTags.EVALUATIONS,
    CacheTags.REASONS,
  );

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

  const where: Prisma.ApplicationWhereInput = {};

  if (stage !== "all") {
    where.stage = stage;
  }

  if (positionId !== "all") {
    where.positionId = positionId;
  }

  if (searchTerm) {
    where.candidate = {
      OR: [
        { firstName: { contains: searchTerm, mode: "insensitive" } },
        { lastName: { contains: searchTerm, mode: "insensitive" } },
        { email: { contains: searchTerm, mode: "insensitive" } },
      ],
    };
  }

  const [applications, totalCount] = await Promise.all([
    prisma.application.findMany({
      where,
      orderBy: { stageChangedAt: "desc" },
      skip: paging.skip,
      take: paging.take,
      select: {
        id: true,
        stage: true,
        stageChangedAt: true,
        candidate: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
        position: {
          select: { id: true, title: true, owner: { select: { name: true } } },
        },
      },
    }),
    prisma.application.count({ where }),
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
};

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
    prisma.application.findMany({
      where: { stage: "triage" },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        positionId: true,
        createdAt: true,
        candidate: { select: { firstName: true, lastName: true } },
        position: { select: { ownerId: true, title: true } },
      },
    }),
    prisma.applicationPhase.findMany({
      where: { status: "awaiting_decision", application: { stage: "in_phases" } },
      select: {
        id: true,
        application: {
          select: {
            id: true,
            positionId: true,
            candidate: { select: { firstName: true, lastName: true } },
            position: { select: { ownerId: true, title: true } },
          },
        },
        positionPhase: { select: { name: true } },
      },
    }),
    prisma.applicationPhase.findMany({
      where: {
        status: "pending",
        application: { stage: "in_phases" },
        sessions: {
          none: { status: { in: ["scheduled", "in_progress"] } },
        },
      },
      select: {
        id: true,
        application: {
          select: {
            id: true,
            positionId: true,
            candidate: { select: { firstName: true, lastName: true } },
            position: { select: { ownerId: true, title: true } },
          },
        },
        positionPhase: {
          select: {
            name: true,
            preparation: preparationReadinessSelect,
          },
        },
      },
    }),
    prisma.position.findMany({
      where: { status: { not: "closed" } },
      orderBy: { title: "asc" },
      select: {
        id: true,
        title: true,
        ownerId: true,
        phases: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            name: true,
            order: true,
            preparation: preparationReadinessSelect,
          },
        },
      },
    }),
    prisma.application.findMany({
      where: { stage: { notIn: [...CLOSED_STAGES] } },
      select: {
        positionId: true,
        stage: true,
        phases: {
          select: {
            positionPhaseId: true,
            status: true,
            positionPhase: { select: { order: true } },
          },
        },
      },
    }),
    prisma.application.findMany({
      where: { stage: "in_phases", decision: null },
      select: {
        id: true,
        positionId: true,
        candidate: { select: { firstName: true, lastName: true } },
        position: {
          select: {
            ownerId: true,
            title: true,
            phases: { select: { id: true, order: true } },
          },
        },
        phases: { select: { positionPhaseId: true, status: true } },
      },
    }),
    prisma.phaseSession.findMany({
      where: {
        status: { in: ["scheduled", "in_progress"] },
        applicationPhase: {
          application: { stage: { notIn: [...CLOSED_STAGES] } },
        },
      },
      orderBy: { scheduledAt: "asc" },
      select: {
        id: true,
        status: true,
        scheduledAt: true,
        interviewers: { select: { userId: true } },
        applicationPhase: {
          select: {
            applicationId: true,
            positionPhase: { select: { name: true } },
            application: {
              select: {
                candidate: { select: { firstName: true, lastName: true } },
                position: { select: { title: true } },
              },
            },
          },
        },
      },
    }),
    prisma.phaseSession.findMany({
      where: {
        status: { in: ["in_progress", "completed"] },
        applicationPhase: {
          status: { notIn: ["advanced", "stopped"] },
          application: { stage: { notIn: [...CLOSED_STAGES] } },
        },
      },
      orderBy: { scheduledAt: "asc" },
      select: {
        id: true,
        scheduledAt: true,
        interviewers: { select: { userId: true } },
        feedbacks: { select: { interviewerId: true, status: true } },
        applicationPhase: {
          select: {
            applicationId: true,
            positionPhase: { select: { name: true } },
            application: {
              select: {
                candidate: { select: { firstName: true, lastName: true } },
                position: { select: { title: true } },
              },
            },
          },
        },
      },
    }),
  ]);

  const applicationsByPosition = new Map<
    string,
    {
      stage: ApplicationStage;
      current: {
        positionPhaseId: string;
        status: ApplicationPhaseStatus;
        order: number;
      } | null;
    }[]
  >();
  for (const application of openApplications) {
    const ordered = application.phases
      .map((phase) => ({
        positionPhaseId: phase.positionPhaseId,
        status: phase.status,
        order: phase.positionPhase.order,
      }))
      .sort((a, b) => a.order - b.order);
    const current =
      ordered.find((phase) => phase.status !== "advanced") ??
      ordered[ordered.length - 1] ??
      null;

    const rows = applicationsByPosition.get(application.positionId) ?? [];
    rows.push({ stage: application.stage, current });
    applicationsByPosition.set(application.positionId, rows);
  }

  const phasesToPrepare = positions.flatMap((position) => {
    const applications = applicationsByPosition.get(position.id) ?? [];

    return position.phases.flatMap((phase, index) => {
      if (isPhasePrepared(phase.preparation)) return [];

      const previousPhase = index > 0 ? position.phases[index - 1] : null;
      const needsPreparation = applications.some((application) => {
        const current = application.current;
        const insidePhase =
          application.stage === "in_phases" &&
          current !== null &&
          (current.positionPhaseId
            ? current.positionPhaseId === phase.id
            : current.order === phase.order) &&
          current.status !== "stopped" &&
          current.status !== "advanced";

        if (insidePhase) return true;

        if (!previousPhase) {
          return application.stage === "triage";
        }

        return (
          application.stage === "in_phases" &&
          current !== null &&
          (current.positionPhaseId
            ? current.positionPhaseId === previousPhase.id
            : current.order === previousPhase.order) &&
          current.status !== "stopped"
        );
      });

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
    .filter((application) => {
      const lastPhase = application.position.phases.reduce<
        { id: string; order: number } | null
      >(
        (best, phase) => (!best || phase.order > best.order ? phase : best),
        null,
      );

      if (!lastPhase) return false;

      return application.phases.some(
        (phase) =>
          phase.positionPhaseId === lastPhase.id && phase.status === "advanced",
      );
    })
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
 * Phases an interviewer has to prepare: those they prepare as default
 * interviewer, and those they meet in a planned or in-progress session of
 * theirs. The same `isPhasePrepared` rule as the board (a missing preparation
 * is not prepared). The exercise is optional and never makes a phase
 * unprepared. Not cached: it depends on the user.
 */
export async function getInterviewerPhasesToPrepare(
  userId: string,
): Promise<ActionCenterData["phasesToPrepare"]> {
  const phases = await prisma.positionPhase.findMany({
    where: {
      position: { status: { not: "closed" } },
      OR: [
        { preparation: { interviewers: { some: { userId } } } },
        {
          applicationPhases: {
            some: {
              sessions: {
                some: {
                  status: { in: [...ACTIVE_SESSION_STATUSES] },
                  interviewers: { some: { userId } },
                },
              },
            },
          },
        },
      ],
    },
    select: {
      id: true,
      name: true,
      position: { select: { id: true, title: true, ownerId: true } },
      preparation: preparationReadinessSelect,
    },
  });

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
    (await prisma.phaseSession.findMany({
      where: {
        status: "completed",
        applicationPhase: {
          status: { notIn: ["advanced", "stopped"] },
          application: {
            stage: { notIn: [...CLOSED_STAGES] },
            position: { ownerId },
          },
        },
      },
      orderBy: { scheduledAt: "asc" },
      select: {
        id: true,
        scheduledAt: true,
        endedAt: true,
        interviewers: {
          select: { userId: true, user: { select: { name: true } } },
        },
        feedbacks: { select: { interviewerId: true, status: true } },
        applicationPhase: {
          select: {
            applicationId: true,
            positionPhase: { select: { name: true } },
            application: {
              select: {
                positionId: true,
                candidate: { select: { firstName: true, lastName: true } },
                position: { select: { ownerId: true, title: true } },
              },
            },
          },
        },
      },
    })) ?? [];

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
 * "Le mie azioni" of one user, shared by the dashboard home and MCP. Not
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

  const upcomingSessions = data.upcomingSessions
    .filter((row) => row.interviewerIds.includes(user.id))
    .sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === "in_progress" ? -1 : 1;
      }
      return a.scheduledAt.getTime() - b.scheduledAt.getTime();
    });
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
        waitingForFeedback: [],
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
  cacheTag(CacheTags.CANDIDATES, entityTag.candidate(candidateId));

  const rows = await prisma.application.findMany({
    where: { candidateId },
    select: { positionId: true },
  });

  return rows.map((row) => row.positionId);
}

/** Ids of the most recent applications, for generateStaticParams */
export async function getRecentApplicationIds(limit = 100): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.CANDIDATES);

  const applications = await prisma.application.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { id: true },
  });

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

const decidedApplicationSelect = {
  id: true,
  decision: true,
  decidedAt: true,
  candidate: { select: { firstName: true, lastName: true } },
  position: { select: { title: true } },
  decider: { select: { id: true, name: true } },
} as const;

type DecidedApplicationRow = {
  id: string;
  decision: string | null;
  decidedAt: Date | null;
  candidate: { firstName: string; lastName: string };
  position: { title: string };
  decider: { id: string; name: string } | null;
};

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

  const where: Prisma.ApplicationWhereInput = { decision: { not: null } };

  if (searchTerm) {
    where.OR = [
      {
        candidate: {
          OR: [
            { firstName: { contains: searchTerm, mode: "insensitive" } },
            { lastName: { contains: searchTerm, mode: "insensitive" } },
          ],
        },
      },
      { position: { title: { contains: searchTerm, mode: "insensitive" } } },
    ];
  }

  const [rows, totalCount] = await Promise.all([
    prisma.application.findMany({
      where,
      orderBy: { decidedAt: "desc" },
      skip: paging.skip,
      take: paging.take,
      select: decidedApplicationSelect,
    }),
    prisma.application.count({ where }),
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

  const row = await prisma.application.findUnique({
    where: { id: applicationId },
    select: {
      ...decidedApplicationSelect,
      decisionReasonId: true,
      decisionNote: true,
      decisionSalary: true,
      decisionContractType: true,
      decisionDailyRate: true,
      decisionDurationMonths: true,
    },
  });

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
