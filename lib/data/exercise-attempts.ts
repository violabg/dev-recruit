import { db } from "@/lib/db";
import type { JsonValue } from "@/lib/db-types";
import type { ExerciseAttemptStatus, FlexibleQuestion } from "@/lib/schemas";
import { splitExerciseQuestions } from "@/lib/utils/question-utils";

/**
 * Exercise attempt read of the candidate's page. All it returns may reach the
 * browser, so it never reads a solution, and it gives the questions only once
 * the attempt has started, the codebase step's material only once that step
 * has. Uncached: it changes during the attempt.
 */

/** A question as the candidate receives it: what it takes to answer it, never its solution */
export type CandidateQuestion = {
  dbId: string;
  type: FlexibleQuestion["type"];
  question: string;
  options: readonly string[];
  codeSnippet: string | null;
  language: string | null;
  timeLimit: number | null;
  /** Where the code of the codebase step comes from; null for any other question */
  source: "git" | "zip" | null;
  /** Of the codebase step only, and null until it starts */
  material: CodebaseMaterial | null;
};

/** What the candidate works with in the codebase step */
export type CodebaseMaterial = {
  repositoryUrl: string | null;
  archiveUrl: string | null;
  archiveName: string | null;
  archiveSize: number | null;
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
  const questions = exercise.exerciseQuestions.map(({ question }): CandidateQuestion => {
    const { id, type, options, codeSnippet, language, timeLimit } = question;
    const shown = { dbId: id, type, question: question.question, options, codeSnippet, language, timeLimit };
    // On any other question the explanation and the keywords are part of the solution
    if (type !== "codebase") return { ...shown, source: null, material: null };

    const { repositoryUrl, archiveUrl, archiveName, archiveSize, explanation, keywords } = question;
    return {
      ...shown,
      source: archiveUrl ? "zip" : "git",
      material: attempt.codebaseStartedAt
        ? { repositoryUrl, archiveUrl, archiveName, archiveSize, instructions: explanation, tags: keywords }
        : null,
    };
  });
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
