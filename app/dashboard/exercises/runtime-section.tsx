import { Suspense } from "react";

import { parsePageParam, parsePageSizeParam } from "@/lib/data/pagination";
import { ExerciseListSkeleton } from "./fallbacks";
import { ExerciseListSection } from "./exercise-list-section";

// ===================
// SEARCH PARAMS TYPES
// ===================

export type ExercisesSearchParams = Promise<{
  search?: string;
  sort?: string;
  filter?: string;
  positionId?: string;
  page?: string;
  pageSize?: string;
}>;

// ===================
// ALLOWED VALUES
// ===================

type ExerciseSort = "newest" | "oldest" | "a-z" | "z-a";

const SORT_VALUES: ExerciseSort[] = ["newest", "oldest", "a-z", "z-a"];

// ===================
// NORMALIZATION FUNCTIONS
// ===================

const normalizeSort = (value?: string): ExerciseSort =>
  value && SORT_VALUES.includes(value as ExerciseSort)
    ? (value as ExerciseSort)
    : "newest";


export const normalizeSearchParams = (params: {
  search?: string;
  sort?: string;
  filter?: string;
  positionId?: string;
  page?: string;
  pageSize?: string;
}) => ({
  search: params.search?.trim() ?? "",
  sort: normalizeSort(params.sort),
  filter: params.filter?.trim() || "all",
  positionId: params.positionId?.trim() || "all",
  page: parsePageParam(params.page),
  pageSize: parsePageSizeParam(params.pageSize),
});

export type NormalizedExercisesParams = ReturnType<typeof normalizeSearchParams>;

// ===================
// RUNTIME SECTION
// ===================

export const ExercisesRuntimeSection = async ({
  searchParams,
}: {
  searchParams: ExercisesSearchParams;
}) => {
  const params = await searchParams;
  const normalizedParams = normalizeSearchParams(params);

  return (
    <>
      <Suspense fallback={<ExerciseListSkeleton />}>
        <ExerciseListSection {...normalizedParams} />
      </Suspense>
    </>
  );
};
