import { getExerciseById, getRecentExerciseIds } from "@/lib/data/exercises";
import { Suspense } from "react";
import {
  ExerciseHeaderSkeleton,
  ExerciseQuestionsTabSkeleton,
  ExerciseSettingsTabSkeleton,
} from "./fallbacks";
import { ExerciseHeader } from "./exercise-header";
import { ExerciseQuestionsContent } from "./exercise-questions-content";
import { ExerciseSettingsContent } from "./exercise-settings-content";

export async function generateStaticParams() {
  const exerciseIds = await getRecentExerciseIds(100);

  return exerciseIds.map((id) => ({ id }));
}

export default function ExerciseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="flex flex-col gap-6">
      <Suspense fallback={<ExerciseHeaderSkeleton />}>
        <ExerciseHeader params={params} />
      </Suspense>

      <Suspense fallback={<ExerciseSettingsTabSkeleton />}>
        <ExerciseSettingsContent params={params} />
      </Suspense>

      <Suspense fallback={<ExerciseQuestionsTabSkeleton />}>
        <ExerciseTabs params={params} />
      </Suspense>
    </div>
  );
}

/** The tabs; nothing is shown for an exercise that does not exist (the header already says so) */
async function ExerciseTabs({ params }: { params: Promise<{ id: string }> }) {
  const exercise = await getExerciseById((await params).id);
  if (!exercise) return null;

  return (
    <div className="flex flex-col gap-6">
      <Suspense fallback={<ExerciseQuestionsTabSkeleton />}>
        <ExerciseQuestionsContent params={params} />
      </Suspense>
    </div>
  );
}
