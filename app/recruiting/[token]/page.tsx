import { AssessmentClient } from "@/components/recruiting/assessment-client";
import { getAssessmentByToken } from "@/lib/data/assessments";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AssessmentSkeleton } from "./fallbacks";

// Server component for the candidate's assessment page
export default async function AssessmentPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense fallback={<AssessmentSkeleton />}>
      <AssessmentContent params={params} />
    </Suspense>
  );
}

async function AssessmentContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const assessmentParams = await params;
  const assessmentData = await getAssessmentByToken(assessmentParams.token);

  if (!assessmentData) {
    notFound();
  }

  if (!assessmentData.sessionLive) {
    return (
      <div className="flex flex-col justify-center items-center min-h-dvh">
        <div className="bg-card shadow-lg p-6 border rounded-lg w-full max-w-md">
          <h1 className="font-bold text-2xl text-center">
            Il test non è più attivo
          </h1>
        </div>
      </div>
    );
  }

  return (
    <AssessmentClient
      assessment={{
        token: assessmentParams.token,
        status: assessmentData.status,
        answers: assessmentData.answers as Record<
          string,
          string | { code: string } | null
        > | null,
        startedAt: assessmentData.startedAt?.toISOString() ?? null,
      }}
      quiz={{
        title: assessmentData.quiz.title,
        timeLimit: assessmentData.quiz.timeLimit,
        questions: assessmentData.quiz.questions,
      }}
      candidate={{
        id: "",
        name: assessmentData.candidate.firstName,
        email: "",
      }}
    />
  );
}
