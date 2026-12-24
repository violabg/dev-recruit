/**
 * Centralized Cache Invalidation Utilities
 *
 * Each entity has one plan builder (`xxxPlan`) that lists the tags a change
 * expires, written once. `invalidateXxxCache` applies it from a Server Action
 * with updateTag, which also renders the current page again in the response of
 * the action and clears the pages the browser of the caller has prefetched.
 *
 * TAGGING RULE (prevents stale data):
 * - A list tags the collection of EVERY entity it reads, joined relations
 *   included (a candidate list with exercise attempt status is tagged
 *   CANDIDATES + EXERCISE_ATTEMPTS + POSITIONS).
 * - A detail tags the entity tag of every row it depends on, never their
 *   collections: a change to another row leaves it cached. Ids known only from
 *   the row are tagged after the query.
 * Every mutation calls the helper of its own entity, and deletes pass
 * `deleted: true` so collections removed by DB cascades are expired too.
 */

import { revalidateTag, updateTag } from "next/cache";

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
  // Notices of the corrections made by an administrator
  CORRECTIONS: "corrections",
} as const;

/**
 * Generate cache tag for a specific entity by ID
 */
export const entityTag = {
  exercise: (id: string) => `exercise-${id}`,
  question: (id: string) => `question-${id}`,
  // The position, its phases and their preparations; not its applications.
  // Plural: renaming it would orphan cached entries
  position: (id: string) => `positions-${id}`,
  // The candidate and everything that happens in their applications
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
 * entity is deleted (see prisma/contract.prisma). Deleting the parent must also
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

/** The cache tags one change expires, in order, each once */
export type InvalidationPlan = string[];

function plan(...tags: (string | false | undefined)[]): InvalidationPlan {
  return [...new Set(tags.filter((tag): tag is string => Boolean(tag)))];
}

/** Merge plans; each tag is expired once, first occurrence first */
export function mergePlans(...plans: InvalidationPlan[]): InvalidationPlan {
  return plan(...plans.flat());
}

const apply = (tags: InvalidationPlan) => tags.forEach((tag) => updateTag(tag));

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
    CacheTags.EXERCISES,
    CacheTags.QUESTIONS,
    ...(deleted ? CASCADE_ON_DELETE.exercise : []),
    exerciseId && entityTag.exercise(exerciseId),
    positionId && entityTag.position(positionId),
  );
}

/** After an exercise is created, updated or deleted */
export const invalidateExerciseCache = (options?: ExerciseChange) =>
  apply(exercisePlan(options));

type QuestionChange = { questionId?: string; exerciseId?: string };

export function questionPlan(options: QuestionChange = {}): InvalidationPlan {
  const { questionId, exerciseId } = options;
  return plan(
    CacheTags.QUESTIONS,
    questionId && entityTag.question(questionId),
    exerciseId && CacheTags.EXERCISES,
    exerciseId && entityTag.exercise(exerciseId),
  );
}

/** After a question is created, updated or deleted */
export const invalidateQuestionCache = (options?: QuestionChange) =>
  apply(questionPlan(options));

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
    CacheTags.POSITIONS,
    ...(options?.deleted ? CASCADE_ON_DELETE.position : []),
    positionId && entityTag.position(positionId),
  );
}

/** After a position is created, updated or deleted */
export const invalidatePositionCache = (
  positionId?: string,
  options?: { deleted?: boolean },
) => apply(positionPlan(positionId, options));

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
    CacheTags.POSITION_PHASES,
    CacheTags.PHASE_PREPARATIONS,
    CacheTags.POSITIONS,
    entityTag.position(positionId),
    phaseId && entityTag.positionPhase(phaseId),
    ...(options?.deleted ? CASCADE_ON_DELETE.positionPhase : []),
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
    CacheTags.PHASE_PREPARATIONS,
    CacheTags.EXERCISES,
    // The phase list of the position shows whether the phase is prepared
    CacheTags.POSITION_PHASES,
    entityTag.positionPhase(phaseId),
    entityTag.position(positionId),
  );
}

export const invalidatePhasePreparationCache = (
  positionId: string,
  phaseId: string,
) => apply(phasePreparationPlan(positionId, phaseId));

// ============================================================================
// Candidates (applications have no tag of their own)
// ============================================================================

type CandidateChange = {
  candidateId?: string;
  /** Candidate was deleted: also expire cascaded exercise attempts, evaluations and sessions */
  deleted?: boolean;
};

/**
 * A candidate after create/update/delete, or one of their applications: the
 * candidate tag covers the details of all of them.
 */
export function candidatePlan(options: CandidateChange = {}): InvalidationPlan {
  return plan(
    CacheTags.CANDIDATES,
    ...(options.deleted ? CASCADE_ON_DELETE.candidate : []),
    options.candidateId && entityTag.candidate(options.candidateId),
  );
}

export const invalidateCandidateCache = (options?: CandidateChange) =>
  apply(candidatePlan(options));

// ============================================================================
// Applications, their phases, sessions and feedbacks
// ============================================================================

type ApplicationProgressChange = {
  candidateId: string;
  applicationPhaseId?: string;
  phaseIds?: string[];
  /** The application was deleted: also expire its cascaded rows */
  deleted?: boolean;
};

/**
 * The progress of an application through the phases of its position: a triage,
 * an advance/stop, a phase entry, a decision. The position itself does not
 * change, so its tags are not expired.
 */
export function applicationProgressPlan(
  change: ApplicationProgressChange,
): InvalidationPlan {
  return plan(
    CacheTags.APPLICATION_PHASES,
    ...candidatePlan(change),
    change.applicationPhaseId &&
      entityTag.applicationPhase(change.applicationPhaseId),
    ...(change.phaseIds ?? []).map(entityTag.applicationPhase),
  );
}

export const invalidateApplicationProgress = (
  change: ApplicationProgressChange,
) => apply(applicationProgressPlan(change));

type SessionChange = {
  candidateId: string;
  applicationPhaseId?: string;
  sessionId?: string;
  /** Session was deleted: also expire its exercise attempts and feedbacks */
  deleted?: boolean;
  /** Set (even to null) when the exercise attempt of the session changed */
  exerciseAttemptId?: string | null;
};

/**
 * A change to a session (schedule, start, end, cancel, no-show, delete...):
 * the session, the application progress and, when given, its exercise attempt.
 */
export function sessionPlan(change: SessionChange): InvalidationPlan {
  const { sessionId, candidateId, applicationPhaseId } = change;
  return mergePlans(
    plan(
      CacheTags.PHASE_SESSIONS,
      CacheTags.SESSION_FEEDBACKS,
      ...(change.deleted ? CASCADE_ON_DELETE.phaseSession : []),
      sessionId && entityTag.phaseSession(sessionId),
    ),
    applicationProgressPlan({ candidateId, applicationPhaseId }),
    change.exerciseAttemptId !== undefined
      ? exerciseAttemptPlan({
          exerciseAttemptId: change.exerciseAttemptId ?? undefined,
        })
      : [],
  );
}

export function invalidateSessionChange(
  ref: Pick<SessionChange, "candidateId" | "applicationPhaseId" | "sessionId">,
  options?: Pick<SessionChange, "deleted" | "exerciseAttemptId">,
) {
  apply(sessionPlan({ ...ref, ...options }));
}

/** After a feedback draft is saved: no cached read holds a draft */
export const invalidateFeedbackDraft = () =>
  apply(plan(CacheTags.SESSION_FEEDBACKS));

/** A change to a session feedback: the feedbacks and the application progress */
export function sessionFeedbackPlan(ref: {
  candidateId: string;
  applicationPhaseId: string;
}): InvalidationPlan {
  return mergePlans(
    plan(CacheTags.SESSION_FEEDBACKS),
    applicationProgressPlan({
      candidateId: ref.candidateId,
      applicationPhaseId: ref.applicationPhaseId,
    }),
  );
}

export const invalidateFeedbackChange = (
  ref: Parameters<typeof sessionFeedbackPlan>[0],
) => apply(sessionFeedbackPlan(ref));

// ============================================================================
// Exercise attempts and evaluations
// ============================================================================

type ExerciseAttemptChange = {
  exerciseAttemptId?: string;
  /** Exercise attempt(s) deleted: also expire cascaded evaluations */
  deleted?: boolean;
};

export function exerciseAttemptPlan(
  options: ExerciseAttemptChange = {},
): InvalidationPlan {
  return plan(
    CacheTags.EXERCISE_ATTEMPTS,
    ...(options.deleted ? CASCADE_ON_DELETE.exerciseAttempt : []),
    options.exerciseAttemptId &&
      entityTag.exerciseAttempt(options.exerciseAttemptId),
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
    CacheTags.EVALUATIONS,
    options.evaluationId && entityTag.evaluation(options.evaluationId),
    options.exerciseAttemptId &&
      entityTag.evaluationExerciseAttempt(options.exerciseAttemptId),
    options.candidateId && entityTag.evaluationCandidate(options.candidateId),
  );
}

export const invalidateEvaluationCache = (options?: EvaluationChange) =>
  apply(evaluationPlan(options));

// ============================================================================
// Settings, presets, reference data, users, reasons, path templates
// ============================================================================

export const presetPlan = (presetIds: string[]): InvalidationPlan =>
  plan(CacheTags.PRESETS, ...presetIds.map(entityTag.preset));

export const invalidatePresetCache = (...presetIds: string[]) =>
  apply(presetPlan(presetIds));

export const invalidateReferenceDataCache = (category?: string) =>
  apply(
    plan(
      CacheTags.REFERENCE_DATA,
      category && entityTag.referenceCategory(category),
    ),
  );

/**
 * Every change to a user: creation, name, email, actor, ban, unban, sessions.
 * Users have no entity tag: the collection tag covers the list, the detail
 * and the participant options.
 */
export const invalidateUserCache = () => apply(plan(CacheTags.USERS));

/**
 * After deleting a user, plus the collections whose ownership/authorship moved
 * when records were reassigned to another user.
 */
export const invalidateUserDeletionCache = (options?: {
  reassigned?: boolean;
  positionIds?: string[];
}) =>
  apply(
    plan(
      CacheTags.USERS,
      ...(options?.reassigned
        ? [
            CacheTags.POSITIONS,
            ...(options.positionIds ?? []).map(entityTag.position),
            CacheTags.CANDIDATES,
            CacheTags.EXERCISES,
            CacheTags.QUESTIONS,
            CacheTags.EVALUATIONS,
          ]
        : []),
    ),
  );

/**
 * Expires the users cache from Route Handlers (such as Better Auth OAuth
 * callbacks), where `updateTag` is not allowed.
 */
export const revalidateUserCache = () =>
  revalidateTag(CacheTags.USERS, { expire: 0 });

/** After the responsible dismisses the notice of a correction */
export const invalidateCorrectionCache = () =>
  apply(plan(CacheTags.CORRECTIONS));

export const reasonPlan = (
  reasonId?: string,
  options?: { deleted?: boolean },
): InvalidationPlan =>
  plan(
    CacheTags.REASONS,
    reasonId && entityTag.reason(reasonId),
    options?.deleted && CacheTags.CANDIDATES,
    options?.deleted && CacheTags.APPLICATION_PHASES,
  );

export const invalidateReasonCache = (
  reasonId?: string,
  options?: { deleted?: boolean },
) => apply(reasonPlan(reasonId, options));

export const pathTemplatePlan = (templateId?: string): InvalidationPlan =>
  plan(
    CacheTags.PATH_TEMPLATES,
    templateId && entityTag.pathTemplate(templateId),
  );

export const invalidatePathTemplateCache = (templateId?: string) =>
  apply(pathTemplatePlan(templateId));
