import { db } from "@/lib/db";
import type { JsonValue } from "@/lib/db-types";
import type { ExerciseAttemptStatus, SavedQuestion } from "@/lib/schemas";
import { mapExerciseQuestionsToFlexible } from "@/lib/utils/question-utils";

/**
 * Exercise attempt reads. The token read is uncached: it changes during the attempt and
 * also exposes whether the session of the exercise attempt is still live.
 */

export type ExerciseAttemptByTokenResult = {
  id: string;
  status: ExerciseAttemptStatus;
  startedAt: Date | null;
  codebaseStartedAt: Date | null;
  answers: JsonValue;
  sessionLive: boolean;
  exercise: {
    title: string;
    timeLimit: number | null;
    questions: SavedQuestion[];
  };
  candidate: { firstName: string };
};

export const getExerciseAttemptByToken = async (
  token: string,
): Promise<ExerciseAttemptByTokenResult | null> => {
  const exerciseAttempt = await db.orm.public.ExerciseAttempt.where({ token })
    .select("id", "status", "startedAt", "codebaseStartedAt", "answers")
    .include("phaseSession", (s) => s.select("status"))
    .include("candidate", (c) => c.select("firstName"))
    .include("exercise", (e) =>
      e
        .select("title", "timeLimit")
        .include("exerciseQuestions", (e) =>
          e.include("question").orderBy((e) => e.order.asc()),
        ),
    )
    .first();

  if (!exerciseAttempt) return null;

  return {
    id: exerciseAttempt.id,
    status: exerciseAttempt.status,
    startedAt: exerciseAttempt.startedAt,
    codebaseStartedAt: exerciseAttempt.codebaseStartedAt ?? null,
    answers: exerciseAttempt.answers ?? null,
    sessionLive: exerciseAttempt.phaseSession.status === "in_progress",
    exercise: {
      title: exerciseAttempt.exercise.title,
      timeLimit: exerciseAttempt.exercise.timeLimit,
      questions: mapExerciseQuestionsToFlexible(exerciseAttempt.exercise.exerciseQuestions),
    },
    candidate: { firstName: exerciseAttempt.candidate.firstName },
  };
};
