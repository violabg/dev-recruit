/**
 * Centralized Cache Invalidation Utilities
 *
 * Provides consistent patterns for invalidating cache tags and paths
 * across the application. Use these helpers instead of calling updateTag()
 * and revalidatePath() directly in server actions.
 *
 * IMPORTANT: Use the correct function based on context:
 * - Server Actions: Use the standard functions (invalidateExerciseCache, etc.)
 * - Route Handlers: Use the *InRouteHandler variants (invalidateEvaluationCacheInRouteHandler, etc.)
 *
 * TAGGING RULE (prevents stale data):
 * Every cached read must `cacheTag()` the collection tag of EVERY entity it
 * reads, including joined/included relations (e.g. a candidate list that
 * includes exercise attempt status is tagged CANDIDATES + EXERCISE_ATTEMPTS + POSITIONS).
 * Every mutation calls the helper of its own entity, and deletes pass
 * `deleted: true` so collections removed by DB cascades are expired too.
 */

import { revalidatePath, revalidateTag, updateTag } from "next/cache";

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

function expireTags(tags: readonly string[]) {
  for (const tag of tags) updateTag(tag);
}

// ============================================================================
// Exercise Cache Invalidation
// ============================================================================

/**
 * Invalidate exercise cache after create/update/delete operations
 */
export function invalidateExerciseCache(options?: {
  exerciseId?: string;
  positionId?: string;
  /** Exercise was deleted: also expire cascaded exercise attempts/evaluations */
  deleted?: boolean;
}) {
  updateTag(CacheTags.EXERCISES);
  updateTag(CacheTags.QUESTIONS);

  if (options?.deleted) {
    expireTags(CASCADE_ON_DELETE.exercise);
  }

  if (options?.exerciseId) {
    updateTag(entityTag.exercise(options.exerciseId));
    revalidatePath(`/dashboard/exercises/${options.exerciseId}`);
    revalidatePath(`/dashboard/exercises/${options.exerciseId}/edit`);
  }

  if (options?.positionId) {
    updateTag(entityTag.position(options.positionId));
  }

  // Always revalidate exercise listing
  revalidatePath("/dashboard/exercises");
}

/**
 * Same tags and paths as invalidateExerciseCache, from Route Handlers (MCP tools
 * included): revalidateTag with { expire: 0 } instead of updateTag.
 */
export function invalidateExerciseCacheInRouteHandler(options: {
  exerciseId?: string;
  positionId?: string;
}) {
  revalidateTag(CacheTags.EXERCISES, { expire: 0 });
  revalidateTag(CacheTags.QUESTIONS, { expire: 0 });

  if (options.exerciseId) {
    revalidateTag(entityTag.exercise(options.exerciseId), { expire: 0 });
    revalidatePath(`/dashboard/exercises/${options.exerciseId}`);
    revalidatePath(`/dashboard/exercises/${options.exerciseId}/edit`);
  }

  if (options.positionId) {
    revalidateTag(entityTag.position(options.positionId), { expire: 0 });
  }

  revalidatePath("/dashboard/exercises");
}

// ============================================================================
// Question Cache Invalidation
// ============================================================================

/**
 * Invalidate question cache after create/update/delete operations
 */
export function invalidateQuestionCache(options?: {
  questionId?: string;
  exerciseId?: string;
}) {
  updateTag(CacheTags.QUESTIONS);

  if (options?.questionId) {
    updateTag(entityTag.question(options.questionId));
  }

  if (options?.exerciseId) {
    updateTag(CacheTags.EXERCISES);
    updateTag(entityTag.exercise(options.exerciseId));
  }
}

/** Same tags as invalidateQuestionCache, from Route Handlers (MCP tools included). */
export function invalidateQuestionCacheInRouteHandler(options: {
  questionId?: string;
  exerciseId?: string;
}) {
  revalidateTag(CacheTags.QUESTIONS, { expire: 0 });

  if (options.questionId) {
    revalidateTag(entityTag.question(options.questionId), { expire: 0 });
  }

  if (options.exerciseId) {
    revalidateTag(CacheTags.EXERCISES, { expire: 0 });
    revalidateTag(entityTag.exercise(options.exerciseId), { expire: 0 });
  }
}

// ============================================================================
// Position Cache Invalidation
// ============================================================================

/**
 * Invalidate position cache after create/update/delete operations
 */
export function invalidatePositionCache(
  positionId?: string,
  options?: {
    /** Position was deleted: also expire cascaded exercises/exercise attempts/etc. */
    deleted?: boolean;
  },
) {
  updateTag(CacheTags.POSITIONS);

  if (options?.deleted) {
    expireTags(CASCADE_ON_DELETE.position);
  }

  if (positionId) {
    updateTag(entityTag.position(positionId));
    revalidatePath(`/dashboard/positions/${positionId}`);
    revalidatePath(`/dashboard/positions/${positionId}/edit`);
  }

  revalidatePath("/dashboard/positions");
}

/**
 * Same tags and paths as invalidatePositionCache (no deletion: MCP never
 * deletes), from Route Handlers (MCP tools included).
 */
export function invalidatePositionCacheInRouteHandler(positionId?: string) {
  revalidateTag(CacheTags.POSITIONS, { expire: 0 });

  if (positionId) {
    revalidateTag(entityTag.position(positionId), { expire: 0 });
    revalidatePath(`/dashboard/positions/${positionId}`);
    revalidatePath(`/dashboard/positions/${positionId}/edit`);
  }

  revalidatePath("/dashboard/positions");
}

// ============================================================================
// Position Phase Cache Invalidation
// ============================================================================

/**
 * Invalidate the phases of a position after a phase is added, edited,
 * reordered or deleted. The preparation entries of the phase are always
 * expired: any phase change can make them stale. Deleting a phase also
 * expires its exercises and questions. Use this in Server Actions only.
 */
export function invalidatePositionPhaseCache(
  positionId: string,
  phaseId?: string,
  options?: {
    /** Phase was deleted: also expire its exercises and questions */
    deleted?: boolean;
  },
) {
  updateTag(CacheTags.POSITION_PHASES);
  updateTag(CacheTags.PHASE_PREPARATIONS);
  updateTag(CacheTags.POSITIONS);
  updateTag(entityTag.position(positionId));

  if (phaseId) {
    updateTag(entityTag.positionPhase(phaseId));
  }

  if (options?.deleted) {
    expireTags(CASCADE_ON_DELETE.positionPhase);
  }

  revalidatePath(`/dashboard/positions/${positionId}`);
  revalidatePath("/dashboard");
}

/**
 * Invalidate the preparation of a phase after a preparation save or an exercise
 * save of the phase. Use this in Server Actions only.
 */
export function invalidatePhasePreparationCache(
  positionId: string,
  phaseId: string,
) {
  updateTag(CacheTags.PHASE_PREPARATIONS);
  updateTag(CacheTags.EXERCISES);
  updateTag(CacheTags.USERS);
  // The phase list of the position shows whether the phase is prepared
  updateTag(CacheTags.POSITION_PHASES);
  updateTag(entityTag.positionPhase(phaseId));
  updateTag(entityTag.position(positionId));

  revalidatePath(`/dashboard/positions/${positionId}/phases/${phaseId}`);
  revalidatePath(`/dashboard/positions/${positionId}`);
  revalidatePath("/dashboard");
}

/**
 * Same tags and paths as invalidatePhasePreparationCache, from Route
 * Handlers (MCP tools included).
 */
export function invalidatePhasePreparationCacheInRouteHandler(
  positionId: string,
  phaseId: string,
) {
  revalidateTag(CacheTags.PHASE_PREPARATIONS, { expire: 0 });
  revalidateTag(CacheTags.EXERCISES, { expire: 0 });
  revalidateTag(CacheTags.USERS, { expire: 0 });
  revalidateTag(CacheTags.POSITION_PHASES, { expire: 0 });
  revalidateTag(entityTag.positionPhase(phaseId), { expire: 0 });
  revalidateTag(entityTag.position(positionId), { expire: 0 });

  revalidatePath(`/dashboard/positions/${positionId}/phases/${phaseId}`);
  revalidatePath(`/dashboard/positions/${positionId}`);
  revalidatePath("/dashboard");
}

// ============================================================================
// Application Phase Cache Invalidation
// ============================================================================

/**
 * Invalidate the progress of an application through the phases of its
 * position after a triage, an advance/stop or a phase entry. Use this in
 * Server Actions only.
 */
export function invalidateApplicationPhaseCache(options: {
  applicationId: string;
  candidateId: string;
  positionId: string;
  applicationPhaseId?: string;
  phaseIds?: string[];
}) {
  updateTag(CacheTags.APPLICATION_PHASES);
  updateTag(CacheTags.CANDIDATES);
  updateTag(CacheTags.POSITIONS);
  updateTag(CacheTags.POSITION_PHASES);
  updateTag(entityTag.candidate(options.candidateId));
  updateTag(entityTag.position(options.positionId));

  if (options.applicationPhaseId) {
    updateTag(entityTag.applicationPhase(options.applicationPhaseId));
  }

  for (const phaseId of options.phaseIds ?? []) {
    updateTag(entityTag.applicationPhase(phaseId));
  }

  revalidatePath(`/dashboard/applications/${options.applicationId}`);
  revalidatePath(`/dashboard/positions/${options.positionId}`);
  revalidatePath("/dashboard");
}

/**
 * Same tags and paths as invalidateApplicationPhaseCache, from Route
 * Handlers (MCP tools included).
 */
export function invalidateApplicationPhaseCacheInRouteHandler(options: {
  applicationId: string;
  candidateId: string;
  positionId: string;
  applicationPhaseId?: string;
  phaseIds?: string[];
}) {
  revalidateTag(CacheTags.APPLICATION_PHASES, { expire: 0 });
  revalidateTag(CacheTags.CANDIDATES, { expire: 0 });
  revalidateTag(CacheTags.POSITIONS, { expire: 0 });
  revalidateTag(CacheTags.POSITION_PHASES, { expire: 0 });
  revalidateTag(entityTag.candidate(options.candidateId), { expire: 0 });
  revalidateTag(entityTag.position(options.positionId), { expire: 0 });

  if (options.applicationPhaseId) {
    revalidateTag(entityTag.applicationPhase(options.applicationPhaseId), {
      expire: 0,
    });
  }

  for (const phaseId of options.phaseIds ?? []) {
    revalidateTag(entityTag.applicationPhase(phaseId), { expire: 0 });
  }

  revalidatePath(`/dashboard/applications/${options.applicationId}`);
  revalidatePath(`/dashboard/positions/${options.positionId}`);
  revalidatePath("/dashboard");
}

// ============================================================================
// Session Cache Invalidation
// ============================================================================

/**
 * Invalidate the sessions of an application phase after scheduling,
 * rescheduling, starting, ending, cancelling or a no-show. A deleted session
 * also expires the exercise attempts and feedbacks removed by cascade. Use this in
 * Server Actions only.
 */
export function invalidateSessionCache(options: {
  sessionId?: string;
  applicationPhaseId: string;
  applicationId: string;
  candidateId: string;
  positionId: string;
  deleted?: boolean;
}) {
  updateTag(CacheTags.PHASE_SESSIONS);
  updateTag(CacheTags.SESSION_FEEDBACKS);

  if (options.deleted) {
    expireTags(CASCADE_ON_DELETE.phaseSession);
  }

  if (options.sessionId) {
    updateTag(entityTag.phaseSession(options.sessionId));
    revalidatePath(`/dashboard/sessions/${options.sessionId}`);
    revalidatePath(`/dashboard/sessions/${options.sessionId}/live`);
    revalidatePath(`/dashboard/sessions/${options.sessionId}/feedback`);
  }

  revalidatePath("/dashboard/agenda");
  revalidatePath(`/dashboard/applications/${options.applicationId}`);
  revalidatePath("/dashboard");
  revalidatePath("/admin/sessions");
}

/**
 * Same tags and paths as invalidateSessionCache (no deletion: MCP never
 * deletes a session), from Route Handlers (MCP tools included).
 */
export function invalidateSessionCacheInRouteHandler(options: {
  sessionId?: string;
  applicationPhaseId: string;
  applicationId: string;
  candidateId: string;
  positionId: string;
}) {
  revalidateTag(CacheTags.PHASE_SESSIONS, { expire: 0 });
  revalidateTag(CacheTags.SESSION_FEEDBACKS, { expire: 0 });

  if (options.sessionId) {
    revalidateTag(entityTag.phaseSession(options.sessionId), { expire: 0 });
    revalidatePath(`/dashboard/sessions/${options.sessionId}`);
    revalidatePath(`/dashboard/sessions/${options.sessionId}/live`);
    revalidatePath(`/dashboard/sessions/${options.sessionId}/feedback`);
  }

  revalidatePath("/dashboard/agenda");
  revalidatePath(`/dashboard/applications/${options.applicationId}`);
  revalidatePath("/dashboard");
  revalidatePath("/admin/sessions");
}

/**
 * Invalidate the feedbacks of a session after a draft save or a submission.
 * Use this in Server Actions only.
 */
export function invalidateSessionFeedbackCache(options: {
  sessionId: string;
  applicationPhaseId: string;
  applicationId: string;
}) {
  updateTag(CacheTags.SESSION_FEEDBACKS);

  revalidatePath(`/dashboard/sessions/${options.sessionId}/feedback`);
  revalidatePath(`/dashboard/sessions/${options.sessionId}`);
  revalidatePath(`/dashboard/sessions/${options.sessionId}/live`);
  revalidatePath(`/dashboard/applications/${options.applicationId}`);
  revalidatePath("/admin/feedbacks");
}

// ============================================================================
// Candidate Cache Invalidation
// ============================================================================

/**
 * Revalidate the pages that show applications: each given application and
 * the home.
 */
function revalidateApplicationPaths(applicationIds: readonly string[]) {
  for (const applicationId of applicationIds) {
    revalidatePath(`/dashboard/applications/${applicationId}`);
  }
  revalidatePath("/dashboard");
}

/**
 * Invalidate candidate cache after create/update/delete operations.
 * Applications have no tag of their own: an application write calls this
 * helper with the candidate, the position(s) and the application id(s).
 */
export function invalidateCandidateCache(options?: {
  candidateId?: string;
  positionId?: string;
  positionIds?: string[];
  applicationId?: string;
  applicationIds?: string[];
  /** Candidate was deleted: also expire cascaded exercise attempts, evaluations and sessions */
  deleted?: boolean;
}) {
  updateTag(CacheTags.CANDIDATES);

  if (options?.deleted) {
    expireTags(CASCADE_ON_DELETE.candidate);
  }

  if (options?.candidateId) {
    updateTag(entityTag.candidate(options.candidateId));
    revalidatePath(`/dashboard/candidates/${options.candidateId}`);
  }

  if (options?.positionId) {
    updateTag(entityTag.position(options.positionId));
    revalidatePath(`/dashboard/positions/${options.positionId}`);
  }

  if (options?.positionIds) {
    for (const positionId of options.positionIds) {
      updateTag(entityTag.position(positionId));
      revalidatePath(`/dashboard/positions/${positionId}`);
    }
  }

  revalidatePath("/dashboard/candidates");
  revalidateApplicationPaths([
    ...(options?.applicationId ? [options.applicationId] : []),
    ...(options?.applicationIds ?? []),
  ]);
}

/**
 * Invalidate candidate cache from Route Handlers (uses revalidateTag instead
 * of updateTag). Used by the resume evaluation stream, which can advance the
 * stage of an application.
 */
export function invalidateCandidateCacheInRouteHandler(options?: {
  candidateId?: string;
  positionId?: string;
  applicationId?: string;
}) {
  revalidateTag(CacheTags.CANDIDATES, { expire: 0 });

  if (options?.candidateId) {
    revalidateTag(entityTag.candidate(options.candidateId), { expire: 0 });
    revalidatePath(`/dashboard/candidates/${options.candidateId}`);
  }

  if (options?.positionId) {
    revalidateTag(entityTag.position(options.positionId), { expire: 0 });
    revalidatePath(`/dashboard/positions/${options.positionId}`);
  }

  revalidatePath("/dashboard/candidates");
  revalidateApplicationPaths(
    options?.applicationId ? [options.applicationId] : [],
  );
}

// ============================================================================
// Exercise Attempt Cache Invalidation
// ============================================================================

/**
 * Invalidate exercise attempt cache after create/update/delete operations
 * Use this in Server Actions only.
 */
export function invalidateExerciseAttemptCache(options?: {
  exerciseAttemptId?: string;
  exerciseId?: string;
  sessionId?: string;
  /** Exercise attempt(s) deleted: also expire cascaded evaluations */
  deleted?: boolean;
}) {
  updateTag(CacheTags.EXERCISE_ATTEMPTS);

  if (options?.deleted) {
    expireTags(CASCADE_ON_DELETE.exerciseAttempt);
  }

  if (options?.exerciseAttemptId) {
    updateTag(entityTag.exerciseAttempt(options.exerciseAttemptId));
  }

  if (options?.exerciseId) {
    revalidatePath(`/dashboard/exercises/${options.exerciseId}`);
  }

  if (options?.sessionId) {
    revalidatePath(`/dashboard/sessions/${options.sessionId}/live`);
  }

  revalidatePath("/dashboard");
}

// ============================================================================
// Evaluation Cache Invalidation
// ============================================================================

/**
 * Invalidate evaluation cache after create/update/delete operations
 * Use this in Server Actions only. For Route Handlers, use invalidateEvaluationCacheInRouteHandler.
 */
export function invalidateEvaluationCache(options?: {
  evaluationId?: string;
  exerciseAttemptId?: string;
  candidateId?: string;
}) {
  updateTag(CacheTags.EVALUATIONS);

  if (options?.evaluationId) {
    updateTag(entityTag.evaluation(options.evaluationId));
  }

  if (options?.exerciseAttemptId) {
    updateTag(entityTag.evaluationExerciseAttempt(options.exerciseAttemptId));
  }

  if (options?.candidateId) {
    updateTag(entityTag.evaluationCandidate(options.candidateId));
    revalidatePath(`/dashboard/candidates/${options.candidateId}`);
  }
}

/**
 * Invalidate evaluation cache from Route Handlers (uses revalidateTag instead of updateTag)
 * Use this in Route Handlers (app/api/*). For Server Actions, use invalidateEvaluationCache.
 *
 * Uses { expire: 0 } for immediate expiration since we want the new data to show right away.
 */
export function invalidateEvaluationCacheInRouteHandler(options?: {
  evaluationId?: string;
  exerciseAttemptId?: string;
  candidateId?: string;
}) {
  revalidateTag(CacheTags.EVALUATIONS, { expire: 0 });

  if (options?.evaluationId) {
    revalidateTag(entityTag.evaluation(options.evaluationId), { expire: 0 });
  }

  if (options?.exerciseAttemptId) {
    revalidateTag(entityTag.evaluationExerciseAttempt(options.exerciseAttemptId), {
      expire: 0,
    });
  }

  if (options?.candidateId) {
    revalidateTag(entityTag.evaluationCandidate(options.candidateId), {
      expire: 0,
    });
    revalidatePath(`/dashboard/candidates/${options.candidateId}`);
  }
}

// ============================================================================
// MCP Admin Page
// ============================================================================

/** The MCP admin page reads uncached data: refresh its path after a change. */
export function invalidateMcpAdminPage() {
  revalidatePath("/dashboard/settings/mcp");
}

// ============================================================================
// Preset Cache Invalidation
// ============================================================================

/**
 * Invalidate preset cache after create/update/delete operations
 */
export function invalidatePresetCache(presetId?: string) {
  updateTag(CacheTags.PRESETS);

  if (presetId) {
    updateTag(entityTag.preset(presetId));
    revalidatePath(`/dashboard/presets/${presetId}`);
    revalidatePath(`/dashboard/presets/${presetId}/edit`);
  }

  revalidatePath("/dashboard/presets");
}

// ============================================================================
// Reference Data Cache Invalidation
// ============================================================================

/**
 * Invalidate reference data cache after create/update/delete operations
 */
export function invalidateReferenceDataCache(category?: string) {
  updateTag(CacheTags.REFERENCE_DATA);
  if (category) updateTag(entityTag.referenceCategory(category));
}

// ============================================================================
// Profile Cache Invalidation
// ============================================================================

/**
 * Invalidate user profile cache
 */
export function invalidateProfileCache() {
  revalidatePath("/dashboard/profile");
  revalidatePath("/dashboard/profile/edit");
  revalidatePath("/dashboard");
}

// ============================================================================
// User Cache Invalidation
// ============================================================================

/**
 * Invalidate the users cache. Every change to a user: creation, name, email,
 * actor, email verification, password, ban, unban, sessions.
 * Users have no entity tag: the collection tag covers the list, the detail
 * and the participant options.
 */
export function invalidateUserCache(userId?: string) {
  updateTag(CacheTags.USERS);
  revalidatePath("/admin/users");
  if (userId) revalidatePath(`/admin/users/${userId}`);
  revalidatePath("/admin");
}

// ============================================================================
// Reason Cache Invalidation
// ============================================================================

/**
 * Invalidate reason cache after create/update/delete operations
 */
export function invalidateReasonCache(
  reasonId?: string,
  options?: { deleted?: boolean }
) {
  updateTag(CacheTags.REASONS);
  if (reasonId) updateTag(entityTag.reason(reasonId));

  if (options?.deleted) {
    updateTag(CacheTags.CANDIDATES);
    updateTag(CacheTags.APPLICATION_PHASES);
  }

  revalidatePath("/admin/reasons");
  if (reasonId && !options?.deleted) {
    revalidatePath(`/admin/reasons/${reasonId}`);
  }
  revalidatePath("/admin");
  revalidatePath("/dashboard");
}

// ============================================================================
// Path Template Cache Invalidation
// ============================================================================

/**
 * Invalidate path template cache after create/update/delete operations
 */
export function invalidatePathTemplateCache(
  templateId?: string,
  options?: { deleted?: boolean }
) {
  updateTag(CacheTags.PATH_TEMPLATES);
  if (templateId) updateTag(entityTag.pathTemplate(templateId));

  revalidatePath("/admin/path-templates");
  if (templateId && !options?.deleted) {
    revalidatePath(`/admin/path-templates/${templateId}`);
  }
  revalidatePath("/admin");
}
