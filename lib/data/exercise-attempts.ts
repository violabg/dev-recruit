import { db } from "@/lib/db";
import type { JsonValue } from "@/lib/db-types";
import type { ExerciseAttemptStatus, FlexibleQuestion } from "@/lib/schemas";
import { splitExerciseQuestions } from "@/lib/utils/question-utils";

/**
 * Exercise attempt read of the candidate's page. All it returns may reach the
 * browser, so it never reads a solution, and it gives the questions only once
 * the attempt has started. Uncached: it changes during the attempt.
 */

/** A question as the candidate receives it: what it takes to answer it, never its solution */
export type CandidateQuestion = {
  dbId: string;
  type: FlexibleQuestion["type"];
  question: string;
  options: readonly string[];
  codeSnippet: string | null;
  language: string | null;
  repositoryUrl: string | null;
  archiveUrl: string | null;
  archiveName: string | null;
  archiveSize: number | null;
  timeLimit: number | null;
  /** Of the codebase step only: on any other question they are part of the solution */
  instructions: string | null;
  tags: readonly string[];
};

export type ExerciseAttemptByTokenResult = {
  status: ExerciseAttemptStatus;
  startedAt: Date | null;
  codebaseStartedAt: Date | null;
  answers: JsonValue;
  /** The session is in progress and the attempt was not cancelled */
  open: boolean;
  exercise: {
    title: string;
    timeLimit: number | null;
    /** Questions answered in the page, the codebase step left out */
    questionCount: number;
    codebase: { timeLimit: number | null } | null;
    /** Empty until the attempt starts */
    questions: CandidateQuestion[];
  };
  candidate: { firstName: string };
};

export const getExerciseAttemptByToken = async (
  token: string,
): Promise<ExerciseAttemptByTokenResult | null> => {
  const attempt = await db.orm.public.ExerciseAttempt.where({ token })
    .select("status", "startedAt", "codebaseStartedAt", "answers")
    .include("phaseSession", (s) => s.select("status"))
    .include("candidate", (c) => c.select("firstName"))
    .include("exercise", (e) =>
      e.select("title", "timeLimit").include("exerciseQuestions", (l) =>
        l
          .select("order")
          // The columns the candidate may see: no right answer, sample answer or sample solution
          .include("question", (q) =>
            q.select(
              "id",
              "type",
              "question",
              "options",
              "codeSnippet",
              "language",
              "repositoryUrl",
              "archiveUrl",
              "archiveName",
              "archiveSize",
              "timeLimit",
              "explanation",
              "keywords",
            ),
          )
          .orderBy((l) => l.order.asc()),
      ),
    )
    .first();

  if (!attempt) return null;

  const { phaseSession, candidate, exercise, ...progress } = attempt;
  const questions = exercise.exerciseQuestions.map(
    ({ question: { id, explanation, keywords, ...question } }): CandidateQuestion => {
      const isCodebase = question.type === "codebase";
      return {
        dbId: id,
        ...question,
        instructions: isCodebase ? explanation : null,
        tags: isCodebase ? keywords : [],
      };
    },
  );
  const { regularQuestions, codebaseQuestion } = splitExerciseQuestions(questions);

  return {
    ...progress,
    open: phaseSession.status === "in_progress" && attempt.status !== "cancelled",
    exercise: {
      title: exercise.title,
      timeLimit: exercise.timeLimit,
      questionCount: regularQuestions.length,
      codebase: codebaseQuestion && { timeLimit: codebaseQuestion.timeLimit },
      questions: attempt.startedAt ? questions : [],
    },
    candidate,
  };
};
