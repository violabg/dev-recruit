import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { SelectOptionsSkeleton } from "@/components/skeletons";
import { ProgrammingLanguageSelectItems } from "@/components/exercises/programming-language-select-items";
import { getAllPositions } from "@/lib/data/positions";
import { getAllPresets } from "@/lib/data/presets";
import { getFavoriteQuestions } from "@/lib/data/questions";
import type { Position } from "@/lib/prisma/client";
import { Skeleton } from "@/components/ui/skeleton";
import { sectionTrail } from "@/components/breadcrumbs";
import { Suspense } from "react";
import { NewExerciseCreationPage, PositionOption } from "./new-exercise-page";

/**
 * Mirrors NewExerciseCreationPage before a position is chosen: the full-width
 * position Select (h-9) followed by the "Seleziona una posizione" prompt.
 * It's a fragment because the page wrapper already applies flex + gap.
 */
const positionsLoaderFallback = (
  <>
    <Skeleton className="rounded-lg w-full h-9" />
    <div className="p-6 border border-muted/50 rounded-xl text-center">
      <p>Seleziona una posizione per iniziare la creazione dell&apos;esercizio.</p>
    </div>
  </>
);

export default function NewExercisePage() {
  const positionsPromise = getAllPositions();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Nuovo esercizio"
        description="Scegli una posizione e costruisci l'esercizio con le domande che preferisci, oppure avvia la generazione AI completa."
        breadcrumbs={sectionTrail(SECTIONS.exercises, { label: "Nuovo esercizio" })}
      />
      <Suspense fallback={positionsLoaderFallback}>
        <PositionsContent positionsPromise={positionsPromise} />
      </Suspense>
    </div>
  );
}

async function PositionsContent({
  positionsPromise,
}: {
  positionsPromise: Promise<Position[]>;
}) {
  const presetsPromise = getAllPresets().catch(() => []);
  const favoriteQuestionsPromise = getFavoriteQuestions().catch(() => []);
  const positions = await positionsPromise;

  const serializedPositions: PositionOption[] = positions.map((position) => ({
    id: position.id,
    title: position.title,
    experienceLevel: position.experienceLevel,
    skills: position.skills,
  }));

  return (
    <NewExerciseCreationPage
      positions={serializedPositions}
      presetsPromise={presetsPromise}
      favoriteQuestionsPromise={favoriteQuestionsPromise}
      languageOptions={
        <Suspense fallback={<SelectOptionsSkeleton />}>
          <ProgrammingLanguageSelectItems />
        </Suspense>
      }
    />
  );
}
