import type { CollectionRowOf } from "@prisma/orm-postgres/orm-client";
import { db } from "@/lib/db";
import { containsPattern, countRows } from "@/lib/db-query";
import type { PositionStatus, QuestionType } from "@/lib/db-types";
import { FlexibleQuestion, SavedQuestion } from "@/lib/schemas";
import { CacheTags, entityTag } from "@/lib/utils/cache-utils";
import { mapExerciseQuestionsToFlexible } from "@/lib/utils/question-utils";
import { cacheLife, cacheTag } from "next/cache";
import { toPaging, pageMeta, type PageMeta } from "./pagination";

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
  skills: readonly string[];
  description: string | null;
};

// Backward compatibility alias
export type Exercise = ExerciseResponse;

/**
 * Paginated exercises result type
 */
export type PaginatedExercises = PageMeta & {
  exercises: ExerciseResponse[];
  fetchError: string | null;
  uniqueLevels: string[];
};

/** An exercise with its position and its questions in order */
export const withLinkedQuestions = db.orm.public.Exercise.fragment((e) =>
  e
    .include("position", (p) => p.select("id", "title", "experienceLevel"))
    .include("exerciseQuestions", (q) =>
      q.include("question").orderBy((q) => q.order.asc()),
    ),
);

export type ExerciseWithLinkedQuestions = CollectionRowOf<
  ReturnType<typeof withLinkedQuestions>
>;

/**
 * Maps an exercise row to the API response format.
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
  page,
  pageSize,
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

  const paging = toPaging(page, pageSize);

  try {
    const matching = db.orm.public.Exercise.with(
      (q) => search && q.where((e) => e.title.ilike(containsPattern(search))),
    )
      .with(
        (q) =>
          filter !== "all" &&
          q.where((e) => e.position.some({ experienceLevel: filter })),
      )
      .with((q) =>
        positionId && positionId !== "all" ? q.where({ positionId }) : null,
      );

    const [exerciseRecords, count] = await Promise.all([
      matching
        .with(withLinkedQuestions)
        .orderBy((e) => {
          if (sort === "a-z") return e.title.asc();
          if (sort === "z-a") return e.title.desc();
          return sort === "oldest" ? e.createdAt.asc() : e.createdAt.desc();
        })
        .offset(paging.skip)
        .limit(paging.take)
        .all(),
      countRows(matching),
    ]);

    exercises = exerciseRecords.map(mapExerciseFromPrisma);
    totalCount = count;

    const experienceLevels =
      await db.orm.public.Position.select("experienceLevel").all();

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

  return {
    exercises,
    fetchError,
    uniqueLevels,
    ...pageMeta(totalCount, paging),
  };
}

/** The position and the questions an exercise detail shows, known from its row */
const tagExerciseRelations = (exercise: {
  positionId: string;
  exerciseQuestions: { questionId: string }[];
}) =>
  cacheTag(
    entityTag.position(exercise.positionId),
    ...exercise.exerciseQuestions.map((row) => entityTag.question(row.questionId)),
  );

/**
 * Fetch exercise with full details including position information
 */
export const getExerciseData = async (
  exerciseId: string
): Promise<{ exercise: ExerciseForEdit; position: PositionDetails } | null> => {
  "use cache";
  cacheLife("hours");
  cacheTag(entityTag.exercise(exerciseId));

  const exercise = await db.orm.public.Exercise.where({ id: exerciseId })
    .include("position", (p) =>
      p.select("id", "title", "experienceLevel", "skills", "description"),
    )
    .include("exerciseQuestions", (q) =>
      q.include("question").orderBy((q) => q.order.asc()),
    )
    .first();

  if (!exercise || !exercise.position) {
    return null;
  }
  tagExerciseRelations(exercise);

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
    skills: exercise.position.skills,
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
  "codebase",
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

  const exercises = await db.orm.public.Exercise.select(
    "id",
    "title",
    "timeLimit",
    "createdAt",
  )
    .include("position", (p) =>
      p.select("id", "title", "experienceLevel", "status"),
    )
    .include("exerciseQuestions", (e) =>
      e.select("id").include("question", (q) => q.select("type")),
    )
    .orderBy((e) => e.createdAt.desc())
    .all();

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

  const exercises = await db.orm.public.Exercise.select("id")
    .orderBy((e) => e.createdAt.desc())
    .limit(limit)
    .all();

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
  cacheTag(entityTag.exercise(exerciseId));

  const exercise = await db.orm.public.Exercise.where({ id: exerciseId })
    .with(withLinkedQuestions)
    .first();

  if (!exercise) {
    return null;
  }
  tagExerciseRelations(exercise);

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
