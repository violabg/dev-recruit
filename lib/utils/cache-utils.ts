/**
 * Centralized Cache Invalidation Utilities
 *
 * Each entity has one plan builder (`xxxPlan`) that lists the tags and the
 * paths a change expires, written once. `invalidateXxxCache` applies it from a
 * Server Action (updateTag, read-your-own-writes); `invalidateXxxCacheInRouteHandler`
 * applies the same plan from a Route Handler (revalidateTag with expire: 0),
 * because updateTag throws outside a server action.
 *
 * TAGGING RULE (prevents stale data):
 * Every cached read must `cacheTag()` the collection tag of EVERY entity it
 * reads, including joined/included relations (e.g. a candidate list that
 * includes exercise attempt status is tagged CANDIDATES + EXERCISE_ATTEMPTS + POSITIONS).
 * Every mutation calls the helper of its own entity, and deletes pass
 * `deleted: true` so collections removed by DB cascades are expired too.
 */

import { revalidatePath, revalidateTag, updateTag } from "next/cache";
import { routes } from "@/lib/routes";

// ============================================================================
// Cache Tag Constants
// ============================================================================

/**
 * Global cache tags for list views and collections
 */
export const CacheTags = {
  // Entity collections
  EXERCISES: "exercises",
  QUESTIONS: "questions",
  POSITIONS: "positions",
  CANDIDATES: "candidates",
  EXERCISE_ATTEMPTS: "exerciseAttempts",
  EVALUATIONS: "evaluations",
  PRESETS: "presets",
  REFERENCE_DATA: "reference-data",
  // Users (staff accounts): reads whose subject is users. Reads that only join a user's name never use it.
  USERS: "users",
  // Reasons of a stop or a rejection (admin list)
  REASONS: "reasons",
  // Path templates with their phases (copied into a position, never read back)
  PATH_TEMPLATES: "path-templates",
  // Phases of a position and their order
  POSITION_PHASES: "position-phases",
  // Preparations of the phases, their items and default interviewers
  PHASE_PREPARATIONS: "phase-preparations",
  // Progress of an application through the phases of its position
  APPLICATION_PHASES: "application-phases",
  // Sessions of an application phase: date, link and panel
  PHASE_SESSIONS: "phase-sessions",
  // Submitted feedbacks of a session with their items
  SESSION_FEEDBACKS: "session-feedbacks",
} as const;

/**
 * Generate cache tag for a specific entity by ID
 */
export const entityTag = {
  exercise: (id: string) => `exercise-${id}`,
  question: (id: string) => `question-${id}`,
  // Plural for historical reasons: renaming it would orphan cached entries
  position: (id: string) => `positions-${id}`,
  candidate: (id: string) => `candidate-${id}`,
  exerciseAttempt: (id: string) => `exercise-attempt-${id}`,
  evaluation: (id: string) => `evaluation-${id}`,
  evaluationExerciseAttempt: (exerciseAttemptId: string) =>
    `evaluation-exercise-attempt-${exerciseAttemptId}`,
  evaluationCandidate: (candidateId: string) =>
    `evaluation-candidate-${candidateId}`,
  preset: (id: string) => `preset-${id}`,
  referenceCategory: (category: string) => `reference-data-${category}`,
  reason: (id: string) => `reason-${id}`,
  pathTemplate: (id: string) => `path-template-${id}`,
  // One phase and everything the phase owns by position (preparation,
  // default interviewers)
  positionPhase: (id: string) => `position-phase-${id}`,
  // One application phase: status, outcome, reason and decision
  applicationPhase: (id: string) => `application-phase-${id}`,
  // One session with its date, link and panel
  phaseSession: (id: string) => `phase-session-${id}`,
} as const;

/**
 * Collections whose rows are removed by an `onDelete: Cascade` when a parent
 * entity is deleted (see prisma/schema.prisma). Deleting the parent must also
 * expire every cached read of these collections, otherwise lists and counts
 * keep showing rows that no longer exist.
 */
const CASCADE_ON_DELETE = {
  position: [
    CacheTags.POSITION_PHASES,
    CacheTags.PHASE_PREPARATIONS,
    CacheTags.EXERCISES,
    CacheTags.QUESTIONS,
    CacheTags.EXERCISE_ATTEMPTS,
    CacheTags.EVALUATIONS,
    CacheTags.CANDIDATES,
    CacheTags.APPLICATION_PHASES,
    CacheTags.PHASE_SESSIONS,
    CacheTags.SESSION_FEEDBACKS,
  ],
  exercise: [CacheTags.EXERCISE_ATTEMPTS, CacheTags.EVALUATIONS],
  candidate: [
    CacheTags.EXERCISE_ATTEMPTS,
    CacheTags.EVALUATIONS,
    CacheTags.APPLICATION_PHASES,
    CacheTags.PHASE_SESSIONS,
    CacheTags.SESSION_FEEDBACKS,
  ],
  exerciseAttempt: [CacheTags.EVALUATIONS],
  phaseSession: [
    CacheTags.EXERCISE_ATTEMPTS,
    CacheTags.EVALUATIONS,
    CacheTags.SESSION_FEEDBACKS,
  ],
  positionPhase: [
    CacheTags.PHASE_PREPARATIONS,
    CacheTags.APPLICATION_PHASES,
    CacheTags.PHASE_SESSIONS,
    CacheTags.SESSION_FEEDBACKS,
    CacheTags.EXERCISE_ATTEMPTS,
    CacheTags.EVALUATIONS,
    CacheTags.EXERCISES,
    CacheTags.QUESTIONS,
  ],
} as const;

// ============================================================================
// Plans and their application
// ============================================================================

/** What one change expires: cache tags and page paths, in order */
export type InvalidationPlan = { tags: string[]; paths: string[] };

/** Where the plan is applied: a Server Action or a Route Handler */
type Mode = "action" | "route";

function plan(tags: (string | false | undefined)[], paths: (string | false | undefined)[]): InvalidationPlan {
  return {
    tags: tags.filter((tag): tag is string => Boolean(tag)),
    paths: paths.filter((path): path is string => Boolean(path)),
  };
}

/** Merge plans; each tag and path is expired once, first occurrence first */
export function mergePlans(...plans: InvalidationPlan[]): InvalidationPlan {
  return {
    tags: [...new Set(plans.flatMap((p) => p.tags))],
    paths: [...new Set(plans.flatMap((p) => p.paths))],
  };
}

function apply({ tags, paths }: InvalidationPlan, mode: Mode = "action") {
  for (const tag of new Set(tags)) {
    if (mode === "action") updateTag(tag);
    else revalidateTag(tag, { expire: 0 });
  }
  for (const path of new Set(paths)) revalidatePath(path);
}

// ============================================================================
// Exercises and questions
// ============================================================================

type ExerciseChange = {
  exerciseId?: string;
  positionId?: string;
  /** Exercise was deleted: also expire cascaded exercise attempts/evaluations */
  deleted?: boolean;
};

export function exercisePlan(options: ExerciseChange = {}): InvalidationPlan {
  const { exerciseId, positionId, deleted } = options;
  return plan(
    [
      CacheTags.EXERCISES,
      CacheTags.QUESTIONS,
      ...(deleted ? CASCADE_ON_DELETE.exercise : []),
      exerciseId && entityTag.exercise(exerciseId),
      positionId && entityTag.position(positionId),
    ],
    [
      exerciseId && routes.exercise(exerciseId),
      exerciseId && routes.exerciseEdit(exerciseId),
      routes.exercises(),
    ],
  );
}

/** After an exercise is created, updated or deleted */
export const invalidateExerciseCache = (options?: ExerciseChange) =>
  apply(exercisePlan(options));
export const invalidateExerciseCacheInRouteHandler = (options: ExerciseChange) =>
  apply(exercisePlan(options), "route");

type QuestionChange = { questionId?: string; exerciseId?: string };

export function questionPlan(options: QuestionChange = {}): InvalidationPlan {
  const { questionId, exerciseId } = options;
  return plan(
    [
      CacheTags.QUESTIONS,
      questionId && entityTag.question(questionId),
      exerciseId && CacheTags.EXERCISES,
      exerciseId && entityTag.exercise(exerciseId),
    ],
    [],
  );
}

/** After a question is created, updated or deleted */
export const invalidateQuestionCache = (options?: QuestionChange) =>
  apply(questionPlan(options));
export const invalidateQuestionCacheInRouteHandler = (options: QuestionChange) =>
  apply(questionPlan(options), "route");

// ============================================================================
// Positions, their phases and preparations
// ============================================================================

export function positionPlan(
  positionId?: string,
  options?: {
    /** Position was deleted: also expire cascaded exercises/exercise attempts/etc. */
    deleted?: boolean;
  },
): InvalidationPlan {
  return plan(
    [
      CacheTags.POSITIONS,
      ...(options?.deleted ? CASCADE_ON_DELETE.position : []),
      positionId && entityTag.position(positionId),
    ],
    [
      positionId && routes.position(positionId),
      positionId && routes.positionEdit(positionId),
      routes.positions(),
    ],
  );
}

/** After a position is created, updated or deleted */
export const invalidatePositionCache = (
  positionId?: string,
  options?: { deleted?: boolean },
) => apply(positionPlan(positionId, options));
export const invalidatePositionCacheInRouteHandler = (positionId?: string) =>
  apply(positionPlan(positionId), "route");

/**
 * The phases of a position after a phase is added, edited, reordered or
 * deleted. The preparation entries of the phase are always expired: any phase
 * change can make them stale. Deleting a phase also expires its exercises and
 * questions.
 */
export function positionPhasePlan(
  positionId: string,
  phaseId?: string,
  options?: {
    /** Phase was deleted: also expire its exercises and questions */
    deleted?: boolean;
  },
): InvalidationPlan {
  return plan(
    [
      CacheTags.POSITION_PHASES,
      CacheTags.PHASE_PREPARATIONS,
      CacheTags.POSITIONS,
      entityTag.position(positionId),
      phaseId && entityTag.positionPhase(phaseId),
      ...(options?.deleted ? CASCADE_ON_DELETE.positionPhase : []),
    ],
    [routes.position(positionId), routes.home()],
  );
}

export const invalidatePositionPhaseCache = (
  positionId: string,
  phaseId?: string,
  options?: { deleted?: boolean },
) => apply(positionPhasePlan(positionId, phaseId, options));

/** The preparation of a phase after a preparation save or an exercise save of the phase */
export function phasePreparationPlan(
  positionId: string,
  phaseId: string,
): InvalidationPlan {
  return plan(
    [
      CacheTags.PHASE_PREPARATIONS,
      CacheTags.EXERCISES,
      CacheTags.USERS,
      // The phase list of the position shows whether the phase is prepared
      CacheTags.POSITION_PHASES,
      entityTag.positionPhase(phaseId),
      entityTag.position(positionId),
    ],
    [
      routes.positionPhase(positionId, phaseId),
      routes.position(positionId),
      routes.home(),
    ],
  );
}

export const invalidatePhasePreparationCache = (
  positionId: string,
  phaseId: string,
) => apply(phasePreparationPlan(positionId, phaseId));
export const invalidatePhasePreparationCacheInRouteHandler = (
  positionId: string,
  phaseId: string,
) => apply(phasePreparationPlan(positionId, phaseId), "route");

// ============================================================================
// Applications, their phases, sessions and feedbacks
// ============================================================================

/** The ids every write on an application returns */
export type ApplicationRef = {
  applicationId: string;
  candidateId: string;
  positionId: string;
};

type ApplicationPhaseChange = ApplicationRef & {
  applicationPhaseId?: string;
  phaseIds?: string[];
};

/**
 * The progress of an application through the phases of its position after a
 * triage, an advance/stop or a phase entry.
 */
export function applicationPhasePlan(
  options: ApplicationPhaseChange,
): InvalidationPlan {
  return plan(
    [
      CacheTags.APPLICATION_PHASES,
      CacheTags.CANDIDATES,
      CacheTags.POSITIONS,
      CacheTags.POSITION_PHASES,
      entityTag.candidate(options.candidateId),
      entityTag.position(options.positionId),
      options.applicationPhaseId &&
        entityTag.applicationPhase(options.applicationPhaseId),
      ...(options.phaseIds ?? []).map(entityTag.applicationPhase),
    ],
    [
      routes.application(options.applicationId),
      routes.position(options.positionId),
      routes.home(),
    ],
  );
}

export const invalidateApplicationPhaseCache = (
  options: ApplicationPhaseChange,
) => apply(applicationPhasePlan(options));
export const invalidateApplicationPhaseCacheInRouteHandler = (
  options: ApplicationPhaseChange,
) => apply(applicationPhasePlan(options), "route");

type SessionChange = ApplicationRef & {
  sessionId?: string;
  applicationPhaseId: string;
  /** Session was deleted: also expire its exercise attempts and feedbacks */
  deleted?: boolean;
};

/**
 * The sessions of an application phase after scheduling, rescheduling,
 * starting, ending, cancelling or a no-show.
 */
export function sessionPlan(options: SessionChange): InvalidationPlan {
  const { sessionId } = options;
  return plan(
    [
      CacheTags.PHASE_SESSIONS,
      CacheTags.SESSION_FEEDBACKS,
      ...(options.deleted ? CASCADE_ON_DELETE.phaseSession : []),
      sessionId && entityTag.phaseSession(sessionId),
    ],
    [
      sessionId && routes.session(sessionId),
      sessionId && routes.sessionLive(sessionId),
      sessionId && routes.sessionFeedback(sessionId),
      routes.agenda(),
      routes.application(options.applicationId),
      routes.home(),
      routes.admin.sessions(),
    ],
  );
}

export const invalidateSessionCache = (options: SessionChange) =>
  apply(sessionPlan(options));
export const invalidateSessionCacheInRouteHandler = (
  options: Omit<SessionChange, "deleted">,
) => apply(sessionPlan(options), "route");

type SessionFeedbackChange = {
  sessionId: string;
  applicationPhaseId: string;
  applicationId: string;
};

/** The feedbacks of a session after a draft save or a submission */
export function sessionFeedbackPlan(
  options: SessionFeedbackChange,
): InvalidationPlan {
  return plan(
    [CacheTags.SESSION_FEEDBACKS],
    [
      routes.sessionFeedback(options.sessionId),
      routes.session(options.sessionId),
      routes.sessionLive(options.sessionId),
      routes.application(options.applicationId),
      routes.admin.feedbacks(),
    ],
  );
}

export const invalidateSessionFeedbackCache = (
  options: SessionFeedbackChange,
) => apply(sessionFeedbackPlan(options));

// ============================================================================
// Candidates (applications have no tag of their own)
// ============================================================================

type CandidateChange = {
  candidateId?: string;
  positionId?: string;
  positionIds?: string[];
  applicationId?: string;
  applicationIds?: string[];
  /** Candidate was deleted: also expire cascaded exercise attempts, evaluations and sessions */
  deleted?: boolean;
};

/**
 * A candidate after create/update/delete. An application write uses it with
 * the candidate, the position(s) and the application id(s).
 */
export function candidatePlan(options: CandidateChange = {}): InvalidationPlan {
  const positionIds = [
    ...(options.positionId ? [options.positionId] : []),
    ...(options.positionIds ?? []),
  ];
  const applicationIds = [
    ...(options.applicationId ? [options.applicationId] : []),
    ...(options.applicationIds ?? []),
  ];
  return plan(
    [
      CacheTags.CANDIDATES,
      ...(options.deleted ? CASCADE_ON_DELETE.candidate : []),
      options.candidateId && entityTag.candidate(options.candidateId),
      ...positionIds.map(entityTag.position),
    ],
    [
      options.candidateId && routes.candidate(options.candidateId),
      ...positionIds.map((id) => routes.position(id)),
      routes.candidates(),
      ...applicationIds.map(routes.application),
      routes.home(),
    ],
  );
}

export const invalidateCandidateCache = (options?: CandidateChange) =>
  apply(candidatePlan(options));
export const invalidateCandidateCacheInRouteHandler = (
  options?: Pick<CandidateChange, "candidateId" | "positionId" | "applicationId">,
) => apply(candidatePlan(options), "route");

// ============================================================================
// Composite changes of the selection flow
// ============================================================================

type ApplicationProgressChange = ApplicationRef & {
  applicationPhaseId?: string;
  phaseIds?: string[];
  /** The application was deleted: also expire its cascaded rows */
  deleted?: boolean;
};

/**
 * A change to the progress of an application: its phases, plus the candidate
 * and the position that show it.
 */
export function applicationProgressPlan(
  change: ApplicationProgressChange,
): InvalidationPlan {
  return mergePlans(
    applicationPhasePlan(change),
    candidatePlan({
      candidateId: change.candidateId,
      positionId: change.positionId,
      applicationId: change.applicationId,
      deleted: change.deleted,
    }),
  );
}

export const invalidateApplicationProgress = (
  change: ApplicationProgressChange,
) => apply(applicationProgressPlan(change));

/**
 * A change to a session (schedule, start, end, cancel, delete...): the
 * session, the application progress and, when given, its exercise attempt.
 */
export function invalidateSessionChange(
  ref: ApplicationRef & { sessionId?: string; applicationPhaseId: string },
  options?: {
    deleted?: boolean;
    /** Set (even to null) when the exercise attempt of the session changed */
    exerciseAttemptId?: string | null;
  },
) {
  apply(
    mergePlans(
      sessionPlan({ ...ref, deleted: options?.deleted }),
      applicationProgressPlan(ref),
      ...(options?.exerciseAttemptId !== undefined
        ? [
            exerciseAttemptPlan({
              exerciseAttemptId: options.exerciseAttemptId ?? undefined,
              sessionId: ref.sessionId,
            }),
          ]
        : []),
    ),
  );
}

/** A change to a session feedback: the feedbacks and the application progress */
export function invalidateFeedbackChange(
  ref: ApplicationRef & { sessionId: string; applicationPhaseId: string },
) {
  apply(mergePlans(sessionFeedbackPlan(ref), applicationProgressPlan(ref)));
}

// ============================================================================
// Exercise attempts and evaluations
// ============================================================================

type ExerciseAttemptChange = {
  exerciseAttemptId?: string;
  exerciseId?: string;
  sessionId?: string;
  /** Exercise attempt(s) deleted: also expire cascaded evaluations */
  deleted?: boolean;
};

export function exerciseAttemptPlan(
  options: ExerciseAttemptChange = {},
): InvalidationPlan {
  return plan(
    [
      CacheTags.EXERCISE_ATTEMPTS,
      ...(options.deleted ? CASCADE_ON_DELETE.exerciseAttempt : []),
      options.exerciseAttemptId &&
        entityTag.exerciseAttempt(options.exerciseAttemptId),
    ],
    [
      options.exerciseId && routes.exercise(options.exerciseId),
      options.sessionId && routes.sessionLive(options.sessionId),
      routes.home(),
    ],
  );
}

export const invalidateExerciseAttemptCache = (
  options?: ExerciseAttemptChange,
) => apply(exerciseAttemptPlan(options));

type EvaluationChange = {
  evaluationId?: string;
  exerciseAttemptId?: string;
  candidateId?: string;
};

export function evaluationPlan(options: EvaluationChange = {}): InvalidationPlan {
  return plan(
    [
      CacheTags.EVALUATIONS,
      options.evaluationId && entityTag.evaluation(options.evaluationId),
      options.exerciseAttemptId &&
        entityTag.evaluationExerciseAttempt(options.exerciseAttemptId),
      options.candidateId && entityTag.evaluationCandidate(options.candidateId),
    ],
    [options.candidateId && routes.candidate(options.candidateId)],
  );
}

export const invalidateEvaluationCache = (options?: EvaluationChange) =>
  apply(evaluationPlan(options));
export const invalidateEvaluationCacheInRouteHandler = (
  options?: EvaluationChange,
) => apply(evaluationPlan(options), "route");

// ============================================================================
// Settings, presets, reference data, users, reasons, path templates
// ============================================================================

/** The MCP admin page reads uncached data: refresh its path after a change. */
export const invalidateMcpAdminPage = () =>
  apply(plan([], [routes.settingsMcp()]));

export const invalidatePresetCache = (presetId?: string) =>
  apply(
    plan(
      [CacheTags.PRESETS, presetId && entityTag.preset(presetId)],
      [
        presetId && routes.preset(presetId),
        presetId && routes.presetEdit(presetId),
        routes.presets(),
      ],
    ),
  );

export const invalidateReferenceDataCache = (category?: string) =>
  apply(
    plan(
      [CacheTags.REFERENCE_DATA, category && entityTag.referenceCategory(category)],
      [],
    ),
  );

/** The profile pages of the current user */
export const invalidateProfileCache = () =>
  apply(plan([], [routes.profile(), routes.profileEdit(), routes.home()]));

/**
 * Every change to a user: creation, name, email, actor, email verification,
 * password, ban, unban, sessions. Users have no entity tag: the collection
 * tag covers the list, the detail and the participant options.
 */
export const invalidateUserCache = (userId?: string) =>
  apply(
    plan(
      [CacheTags.USERS],
      [routes.admin.users(), userId && routes.admin.user(userId), routes.admin.home()],
    ),
  );

export const invalidateReasonCache = (
  reasonId?: string,
  options?: { deleted?: boolean },
) =>
  apply(
    plan(
      [
        CacheTags.REASONS,
        reasonId && entityTag.reason(reasonId),
        options?.deleted && CacheTags.CANDIDATES,
        options?.deleted && CacheTags.APPLICATION_PHASES,
      ],
      [
        routes.admin.reasons(),
        reasonId && !options?.deleted && routes.admin.reason(reasonId),
        routes.admin.home(),
        routes.home(),
      ],
    ),
  );

export const invalidatePathTemplateCache = (
  templateId?: string,
  options?: { deleted?: boolean },
) =>
  apply(
    plan(
      [CacheTags.PATH_TEMPLATES, templateId && entityTag.pathTemplate(templateId)],
      [
        routes.admin.pathTemplates(),
        templateId && !options?.deleted && routes.admin.pathTemplate(templateId),
        routes.admin.home(),
      ],
    ),
  );
