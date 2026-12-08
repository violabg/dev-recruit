import { routes } from "@/lib/routes";
import { SelectOptionsSkeleton } from "@/components/skeletons";
import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { EditExerciseForm } from "@/components/exercises/edit-exercise-form";
import { ProgrammingLanguageSelectItems } from "@/components/exercises/programming-language-select-items";
import { getAllPresets } from "@/lib/data/presets";
import { getFavoriteQuestions } from "@/lib/data/questions";
import { getExerciseData } from "@/lib/data/exercises";
import { sectionTrail } from "@/components/breadcrumbs";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditExerciseSkeleton } from "./fallbacks";

export default async function EditExercisePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<EditExerciseSkeleton />}>
      <EditExerciseContent params={params} />
    </Suspense>
  );
}

async function EditExerciseContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  // Start the (cached) presets query without awaiting it: it runs in parallel
  // with the exercise fetch and streams into the client editor via use().
  const presetsPromise = getAllPresets().catch(() => []);
  const favoriteQuestionsPromise = getFavoriteQuestions().catch(() => []);
  const awaitedParams = await params;
  const data = await getExerciseData(awaitedParams.id);

  if (!data) return notFound();

  const { exercise, position } = data;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Modifica esercizio"
        breadcrumbs={sectionTrail(
          SECTIONS.exercises,
          { label: exercise.title, href: routes.exercise(exercise.id) },
          { label: "Modifica" },
        )}
      />
      <EditExerciseForm
        exercise={exercise}
        position={position}
        presetsPromise={presetsPromise}
        favoriteQuestionsPromise={favoriteQuestionsPromise}
        languageOptions={
          <Suspense key="languages" fallback={<SelectOptionsSkeleton />}>
            <ProgrammingLanguageSelectItems />
          </Suspense>
        }
      />
    </div>
  );
}
