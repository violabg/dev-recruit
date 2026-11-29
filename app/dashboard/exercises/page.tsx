import PageHeader from "@/components/page-header";
import PositionLevelOptions from "@/components/positions/position-level-options";
import { SearchAndFilterExercises } from "@/components/exercises/search-and-filter-exercises";
import { getPositionItemsForSelect } from "@/lib/data/positions";
import { Suspense } from "react";
import { FiltersSkeleton, ExerciseListSkeleton } from "./fallbacks";
import { NewExerciseButton } from "./new-exercise-button";
import {
  ExercisesRuntimeSection,
  type ExercisesSearchParams,
} from "./runtime-section";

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
        description="Gestisci gli esercizi per le tue posizioni aperte"
        actionBtns={<NewExerciseButton />}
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
