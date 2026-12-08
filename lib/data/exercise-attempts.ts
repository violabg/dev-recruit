import prisma from "@/lib/prisma";
import type { Prisma } from "@/lib/prisma/client";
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
  answers: Prisma.JsonValue;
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
  const exerciseAttempt = await prisma.exerciseAttempt.findUnique({
    where: { token },
    select: {
      id: true,
      status: true,
      startedAt: true,
      codebaseStartedAt: true,
      answers: true,
      phaseSession: { select: { status: true } },
      candidate: { select: { firstName: true } },
      exercise: {
        select: {
          title: true,
          timeLimit: true,
          exerciseQuestions: {
            orderBy: { order: "asc" },
            include: { question: true },
          },
        },
      },
    },
  });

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
