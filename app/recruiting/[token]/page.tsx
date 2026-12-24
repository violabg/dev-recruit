import { ExerciseAttemptClient } from "@/components/recruiting/exercise-attempt-client";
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
  const exerciseAttemptParams = await params;
  const exerciseAttemptData = await getExerciseAttemptByToken(exerciseAttemptParams.token);

  if (!exerciseAttemptData) {
    notFound();
  }

  if (!exerciseAttemptData.sessionLive) {
    return (
      <div className="flex flex-col justify-center items-center min-h-dvh">
        <div className="bg-card shadow-lg p-6 border rounded-lg w-full max-w-md">
          <h1 className="font-bold text-2xl text-center">
            L&apos;esercizio non è più attivo
          </h1>
        </div>
      </div>
    );
  }

  return (
    <ExerciseAttemptClient
      exerciseAttempt={{
        token: exerciseAttemptParams.token,
        status: exerciseAttemptData.status,
        answers: exerciseAttemptData.answers as Record<
          string,
          string | { code: string } | null
        > | null,
        startedAt: exerciseAttemptData.startedAt?.toISOString() ?? null,
        codebaseStartedAt:
          exerciseAttemptData.codebaseStartedAt?.toISOString() ?? null,
      }}
      exercise={{
        title: exerciseAttemptData.exercise.title,
        timeLimit: exerciseAttemptData.exercise.timeLimit,
        questions: exerciseAttemptData.exercise.questions,
      }}
      candidate={{
        id: "",
        name: exerciseAttemptData.candidate.firstName,
        email: "",
      }}
    />
  );
}
