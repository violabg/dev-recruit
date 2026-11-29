import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import prisma from "@/lib/prisma";
import {
  Prisma,
  type PositionStatus,
  type QuestionType,
} from "@/lib/prisma/client";
import { FlexibleQuestion, SavedQuestion } from "@/lib/schemas";
import { CacheTags, entityTag } from "@/lib/utils/cache-utils";
import { mapExerciseQuestionsToFlexible } from "@/lib/utils/question-utils";
import { cacheLife, cacheTag } from "next/cache";

// Type for exercise with linked questions from ExerciseQuestion join table - exported for use in exercise attempts
export type ExerciseWithLinkedQuestions = Prisma.ExerciseGetPayload<{
  include: {
    position: {
      select: {
        id: true;
        title: true;
        experienceLevel: true;
      };
    };
    exerciseQuestions: {
      include: {
        question: true;
      };
      orderBy: {
        order: "asc";
      };
    };
  };
}>;

// ====================
// ENTITY TYPES
// ====================

/**
 * Exercise API response DTO - primary entity type for components.
 * Questions are now always loaded from linked Question entities.
 * Uses SavedQuestion since questions from DB always have an id.
 */
export type ExerciseResponse = {
  id: string;
  title: string;
  createdAt: string;
  positionId: string;
  positions: {
    id: string;
    title: string;
    experienceLevel: string;
  } | null;
  timeLimit: number | null;
  questions: SavedQuestion[];
  questionCount: number;
};

/**
 * Exercise entity for edit operations.
 */
export type ExerciseForEdit = {
  id: string;
  title: string;
  positionId: string;
  questions: FlexibleQuestion[];
  timeLimit: number | null;
};

/**
 * Position details returned with exercise data.
 */
export type PositionDetails = {
  id: string;
  title: string;
  experienceLevel: string;
  skills: string[];
  description: string | null;
};

// Backward compatibility alias
export type Exercise = ExerciseResponse;

/**
 * Paginated exercises result type
 */
export type PaginatedExercises = {
  exercises: ExerciseResponse[];
  totalCount: number;
  currentPage: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
  fetchError: string | null;
  uniqueLevels: string[];
};

// Include pattern for exercise with linked questions - exported for use in `exercise-attempts.ts`
export const EXERCISE_INCLUDE_WITH_LINKED_QUESTIONS = {
  position: {
    select: {
      id: true,
      title: true,
      experienceLevel: true,
    },
  },
  exerciseQuestions: {
    include: {
      question: true,
    },
    orderBy: {
      order: "asc" as const,
    },
  },
} as const;

const EXERCISE_INCLUDE_WITH_POSITION_DETAILS = {
  position: {
    select: {
      id: true,
      title: true,
      experienceLevel: true,
      skills: true,
      description: true,
    },
  },
  exerciseQuestions: {
    include: {
      question: true,
    },
    orderBy: {
      order: "asc" as const,
    },
  },
} as const;

/**
 * Maps exercise data from Prisma to API response format.
 * Exported for use by `exercise-attempts.ts`
 */
export const mapExerciseFromPrisma = (
  exercise: ExerciseWithLinkedQuestions
): ExerciseResponse => ({
  id: exercise.id,
  title: exercise.title,
  createdAt: exercise.createdAt.toISOString(),
  positionId: exercise.positionId,
  positions: exercise.position
    ? {
        id: exercise.position.id,
        title: exercise.position.title,
        experienceLevel: exercise.position.experienceLevel,
      }
    : null,
  timeLimit: exercise.timeLimit,
  questions: mapExerciseQuestionsToFlexible(exercise.exerciseQuestions),
  questionCount: exercise.exerciseQuestions.length,
});

export async function getExercises({
  search,
  sort,
  filter,
  positionId,
  page = 1,
  pageSize = DEFAULT_PAGE_SIZE,
}: {
  search: string;
  sort: string;
  filter: string;
  positionId?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedExercises> {
  "use cache";
  cacheLife("hours");
  // Joins positions (title/level filter) and linked questions
  cacheTag(CacheTags.EXERCISES, CacheTags.POSITIONS, CacheTags.QUESTIONS);

  let exercises: ExerciseResponse[] = [];
  let fetchError: string | null = null;
  let uniqueLevels: string[] = [];
  let totalCount = 0;

  const normalizedPage = typeof page === "number" && page > 0 ? page : 1;
  const normalizedPageSize =
    typeof pageSize === "number" && pageSize > 0 ? pageSize : DEFAULT_PAGE_SIZE;

  try {
    const where: Prisma.ExerciseWhereInput = {};

    if (search) {
      where.title = {
        contains: search,
        mode: "insensitive",
      };
    }

    if (filter !== "all") {
      where.position = {
        experienceLevel: filter,
      };
    }

    if (positionId && positionId !== "all") {
      where.positionId = positionId;
    }

    const orderByMap: Record<string, Prisma.ExerciseOrderByWithRelationInput> = {
      newest: { createdAt: "desc" },
      oldest: { createdAt: "asc" },
      "a-z": { title: "asc" },
      "z-a": { title: "desc" },
    };

    const orderBy = orderByMap[sort] ?? orderByMap.newest;

    const [exerciseRecords, count] = await Promise.all([
      prisma.exercise.findMany({
        where,
        orderBy,
        include: EXERCISE_INCLUDE_WITH_LINKED_QUESTIONS,
        skip: (normalizedPage - 1) * normalizedPageSize,
        take: normalizedPageSize,
      }),
      prisma.exercise.count({ where }),
    ]);

    exercises = exerciseRecords.map(mapExerciseFromPrisma);
    totalCount = count;

    const experienceLevels = await prisma.position.findMany({
      where: {},
      select: { experienceLevel: true },
    });

    uniqueLevels = Array.from(
      new Set(
        experienceLevels
          .map((item) => item.experienceLevel)
          .filter((level): level is string => Boolean(level))
      )
    );
  } catch (error) {
    fetchError =
      error instanceof Error ? error.message : "An unexpected error occurred.";
    exercises = [];
    uniqueLevels = [];
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / normalizedPageSize));

  return {
    exercises,
    fetchError,
    uniqueLevels,
    totalCount,
    currentPage: normalizedPage,
    totalPages,
    hasNextPage: normalizedPage < totalPages,
    hasPrevPage: normalizedPage > 1,
  };
}

/**
 * Fetch exercise with full details including position information
 */
export const getExerciseData = async (
  exerciseId: string
): Promise<{ exercise: ExerciseForEdit; position: PositionDetails } | null> => {
  "use cache";
  cacheLife("hours");
  cacheTag(
    CacheTags.EXERCISES,
    CacheTags.POSITIONS,
    CacheTags.QUESTIONS,
    entityTag.exercise(exerciseId),
  );

  const exercise = await prisma.exercise.findFirst({
    where: { id: exerciseId },
    include: EXERCISE_INCLUDE_WITH_POSITION_DETAILS,
  });

  if (!exercise || !exercise.position) {
    return null;
  }

  const hydratedExercise: ExerciseForEdit = {
    id: exercise.id,
    title: exercise.title,
    positionId: exercise.positionId,
    questions: mapExerciseQuestionsToFlexible(exercise.exerciseQuestions),
    timeLimit: exercise.timeLimit,
  };

  const position: PositionDetails = {
    id: exercise.position.id,
    title: exercise.position.title,
    experienceLevel: exercise.position.experienceLevel,
    skills: exercise.position.skills as string[],
    description: exercise.position.description,
  };

  return { exercise: hydratedExercise, position };
};

/**
 * Light option of the existing-exercise picker of a position.
 */
export type ExercisePickerOption = {
  id: string;
  title: string;
  timeLimit: number | null;
  createdAt: Date;
  questionCount: number;
  /** distinct types of the exercise questions, in QuestionType enum order */
  questionTypes: QuestionType[];
  position: {
    id: string;
    title: string;
    experienceLevel: string;
    status: PositionStatus;
  };
};

const QUESTION_TYPE_ORDER: QuestionType[] = [
  "multiple_choice",
  "open_question",
  "code_snippet",
  "behavioral_scenario",
];

/**
 * Every exercise of every author and every position status, as light options for
 * the picker that adds existing exercises to a position.
 */
export async function getExercisePickerOptions(): Promise<ExercisePickerOption[]> {
  "use cache";
  cacheLife("hours");
  // Joins positions and the linked questions' type
  cacheTag(CacheTags.EXERCISES, CacheTags.QUESTIONS, CacheTags.POSITIONS);

  const exercises = await prisma.exercise.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      title: true,
      timeLimit: true,
      createdAt: true,
      position: {
        select: { id: true, title: true, experienceLevel: true, status: true },
      },
      exerciseQuestions: { select: { question: { select: { type: true } } } },
    },
  });

  return exercises.map(({ exerciseQuestions, ...exercise }) => ({
    ...exercise,
    questionCount: exerciseQuestions.length,
    questionTypes: QUESTION_TYPE_ORDER.filter((type) =>
      exerciseQuestions.some((qq) => qq.question.type === type),
    ),
  }));
}

/**
 * Returns last N exercise IDs for generateStaticParams.
 */
export const getRecentExerciseIds = async (limit = 100): Promise<string[]> => {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.EXERCISES);

  const exercises = await prisma.exercise.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { id: true },
  });

  return exercises.map((q) => q.id);
};

/**
 * Exercise detail for detail page view.
 */
export type ExerciseDetail = {
  id: string;
  title: string;
  positionId: string;
  timeLimit: number | null;
  questions: FlexibleQuestion[];
  createdAt: string;
  position: {
    id: string;
    title: string;
    experienceLevel: string;
  } | null;
};

/**
 * Fetch exercise by ID with position info for detail page
 */
export const getExerciseById = async (
  exerciseId: string
): Promise<ExerciseDetail | null> => {
  "use cache";
  cacheLife("hours");
  cacheTag(
    CacheTags.EXERCISES,
    CacheTags.POSITIONS,
    CacheTags.QUESTIONS,
    entityTag.exercise(exerciseId),
  );

  const exercise = await prisma.exercise.findFirst({
    where: { id: exerciseId },
    include: EXERCISE_INCLUDE_WITH_LINKED_QUESTIONS,
  });

  if (!exercise) {
    return null;
  }

  return {
    id: exercise.id,
    title: exercise.title,
    positionId: exercise.positionId,
    timeLimit: exercise.timeLimit,
    questions: mapExerciseQuestionsToFlexible(exercise.exerciseQuestions),
    createdAt: exercise.createdAt.toISOString(),
    position: exercise.position
      ? {
          id: exercise.position.id,
          title: exercise.position.title,
          experienceLevel: exercise.position.experienceLevel,
        }
      : null,
  };
};
