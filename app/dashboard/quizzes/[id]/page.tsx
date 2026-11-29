import { getQuizById, getRecentQuizIds } from "@/lib/data/quizzes";
import { Suspense } from "react";
import {
  QuizHeaderSkeleton,
  QuizQuestionsTabSkeleton,
  QuizSettingsTabSkeleton,
} from "./fallbacks";
import { QuizHeader } from "./quiz-header";
import { QuizQuestionsContent } from "./quiz-questions-content";
import { QuizSettingsContent } from "./quiz-settings-content";

export async function generateStaticParams() {
  const quizIds = await getRecentQuizIds(100);

  return quizIds.map((id) => ({ id }));
}

export default function QuizDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="flex flex-col gap-6">
      <Suspense fallback={<QuizHeaderSkeleton />}>
        <QuizHeader params={params} />
      </Suspense>

      <Suspense fallback={<QuizSettingsTabSkeleton />}>
        <QuizSettingsContent params={params} />
      </Suspense>

      <Suspense fallback={<QuizQuestionsTabSkeleton />}>
        <QuizTabs params={params} />
      </Suspense>
    </div>
  );
}

/** The tabs; nothing is shown for a quiz that does not exist (the header already says so) */
async function QuizTabs({ params }: { params: Promise<{ id: string }> }) {
  const quiz = await getQuizById((await params).id);
  if (!quiz) return null;

  return (
    <div className="flex flex-col gap-6">
      <Suspense fallback={<QuizQuestionsTabSkeleton />}>
        <QuizQuestionsContent params={params} />
      </Suspense>
    </div>
  );
}
