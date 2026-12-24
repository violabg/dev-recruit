import { ExerciseAttemptClient } from "@/components/recruiting/exercise-attempt-client";
import { ExerciseAttemptInactive } from "@/components/recruiting/exercise-attempt-inactive";
import { ExerciseAttemptIntro } from "@/components/recruiting/exercise-attempt-intro";
import type { ExerciseAnswers } from "@/hooks/use-exercise-answers";
import { getExerciseAttemptByToken } from "@/lib/data/exercise-attempts";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ExerciseAttemptSkeleton } from "./fallbacks";

// Server component for the candidate's exercise attempt page
export default async function ExerciseAttemptPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense fallback={<ExerciseAttemptSkeleton />}>
      <ExerciseAttemptContent params={params} />
    </Suspense>
  );
}

async function ExerciseAttemptContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  await connection(); // The attempt changes while it is open: read it at request time only
  const { token } = await params;
  const attempt = await getExerciseAttemptByToken(token);

  if (!attempt) notFound();
  if (!attempt.open) return <ExerciseAttemptInactive />;

  const { title, timeLimit, questionCount, codebase, questions } = attempt.exercise;

  if (attempt.status === "pending") {
    return (
      <ExerciseAttemptIntro
        token={token}
        exercise={{ title, timeLimit, questionCount, codebase }}
      />
    );
  }

  return (
    <ExerciseAttemptClient
      exerciseAttempt={{
        token,
        status: attempt.status,
        answers: attempt.answers as ExerciseAnswers | null,
        startedAt: attempt.startedAt?.toISOString() ?? null,
        codebaseStartedAt: attempt.codebaseStartedAt?.toISOString() ?? null,
      }}
      exercise={{ title, timeLimit, questions }}
      candidateName={attempt.candidate.firstName}
    />
  );
}
