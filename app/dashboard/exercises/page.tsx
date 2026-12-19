import PageHeader from "@/components/page-header";
import { CreateExerciseForPhaseDialog } from "@/components/exercises/create-exercise-for-phase-dialog";
import PositionLevelOptions from "@/components/positions/position-level-options";
import { SearchAndFilterExercises } from "@/components/exercises/search-and-filter-exercises";
import { ButtonSkeleton } from "@/components/skeletons";
import { getCurrentUser } from "@/lib/auth-server";
import { getPhasesWithoutExercise } from "@/lib/data/position-phases";
import { getPositionItemsForSelect } from "@/lib/data/positions";
import { connection } from "next/server";
import { Suspense } from "react";
import { FiltersSkeleton, ExerciseListSkeleton } from "./fallbacks";
import {
  ExercisesRuntimeSection,
  type ExercisesSearchParams,
} from "./runtime-section";

async function CreateExerciseAction() {
  await connection();
  const [user, phases] = await Promise.all([
    getCurrentUser(),
    getPhasesWithoutExercise(),
  ]);
  if (!user) return null;

  const editable =
    user.actor === "admin"
      ? phases
      : phases.filter(
          (phase) =>
            phase.ownerId === user.id || phase.interviewerIds.includes(user.id),
        );

  return <CreateExerciseForPhaseDialog phases={editable} />;
}

/**
 * CACHE COMPONENTS ARCHITECTURE:
 *
 * This page uses Cache Components for optimal performance:
 *
 * 1. Static Shell (prerendered at build time):
 *    - Page title, navigation buttons
 *
 * 2. Runtime Section (with nested Suspense boundaries):
 *    - ExerciseFiltersSection: Cached filter options (uniqueLevels, positions)
 *    - ExerciseListSection: Cached exercise data with search/filter/sort
 *
 * 3. Caching Strategy:
 *    - Filter options tagged "exercises" + "positions"
 *    - Exercise list tagged "exercises"
 *    - Both use "hours" cache lifetime
 *
 * Dynamic search/sort/filter triggers fresh fetch via searchParams
 */
export default async function ExercisesPage({
  searchParams,
}: {
  searchParams: ExercisesSearchParams;
}) {
  const positionItems = await getPositionItemsForSelect();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Esercizi"
        description="Gli esercizi pratici delle fasi delle posizioni. Ogni fase può avere un esercizio, creato da zero o copiato dalla libreria."
        actionBtns={
          <Suspense fallback={<ButtonSkeleton size="sm" className="w-48" />}>
            <CreateExerciseAction />
          </Suspense>
        }
      />
      <div className="@container flex flex-col gap-6">
        <Suspense fallback={<FiltersSkeleton />}>
          <SearchAndFilterExercises
            levelsOptions={<PositionLevelOptions />}
            positionItems={positionItems}
          />
        </Suspense>

        <Suspense fallback={<ExerciseListSkeleton />}>
          <ExercisesRuntimeSection searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
