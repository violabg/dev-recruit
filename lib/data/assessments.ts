import prisma from "@/lib/prisma";
import type { Prisma } from "@/lib/prisma/client";
import type { AssessmentStatus, SavedQuestion } from "@/lib/schemas";
import { mapQuizQuestionsToFlexible } from "@/lib/utils/question-utils";

/**
 * Assessment reads. The token read is uncached: it changes during the test and
 * also exposes whether the session of the assessment is still live.
 */

export type AssessmentByTokenResult = {
  id: string;
  status: AssessmentStatus;
  startedAt: Date | null;
  answers: Prisma.JsonValue;
  sessionLive: boolean;
  quiz: {
    title: string;
    timeLimit: number | null;
    questions: SavedQuestion[];
  };
  candidate: { firstName: string };
};

export const getAssessmentByToken = async (
  token: string,
): Promise<AssessmentByTokenResult | null> => {
  const assessment = await prisma.assessment.findUnique({
    where: { token },
    select: {
      id: true,
      status: true,
      startedAt: true,
      answers: true,
      phaseSession: { select: { status: true } },
      candidate: { select: { firstName: true } },
      quiz: {
        select: {
          title: true,
          timeLimit: true,
          quizQuestions: {
            orderBy: { order: "asc" },
            include: { question: true },
          },
        },
      },
    },
  });

  if (!assessment) return null;

  return {
    id: assessment.id,
    status: assessment.status,
    startedAt: assessment.startedAt,
    answers: assessment.answers ?? null,
    sessionLive: assessment.phaseSession.status === "in_progress",
    quiz: {
      title: assessment.quiz.title,
      timeLimit: assessment.quiz.timeLimit,
      questions: mapQuizQuestionsToFlexible(assessment.quiz.quizQuestions),
    },
    candidate: { firstName: assessment.candidate.firstName },
  };
};
