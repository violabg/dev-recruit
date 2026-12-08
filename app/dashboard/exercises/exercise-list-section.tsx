import { ExerciseGrid } from "@/components/exercises/exercise-grid";
import { ExerciseTable } from "@/components/exercises/exercise-table";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { UrlPagination } from "@/components/ui/url-pagination";
import { getExercises } from "@/lib/data/exercises";
import { routes } from "@/lib/routes";
import { FileQuestion } from "lucide-react";
import Link from "next/link";

import { ExerciseViewTabs } from "./exercise-view-tabs";
import type { NormalizedExercisesParams } from "./runtime-section";

type ExerciseListSectionProps = NormalizedExercisesParams;

/**
 * ExerciseListSection - Server component that renders the exercise list
 * Fetches cached exercise data and renders either table or grid view
 */
export async function ExerciseListSection({
  search,
  sort,
  filter,
  positionId,
  view,
  page,
  pageSize,
}: ExerciseListSectionProps) {
  const {
    exercises,
    fetchError,
    totalCount,
    currentPage,
    totalPages,
    hasNextPage,
    hasPrevPage,
  } = await getExercises({
    search,
    sort,
    filter,
    positionId,
    page,
    pageSize,
  });

  if (fetchError) {
    return (
      <div className="bg-destructive/15 p-4 rounded-md text-destructive">
        <p>Si è verificato un errore nel caricamento degli esercizi: {fetchError}</p>
      </div>
    );
  }

  const hasExercises = exercises && exercises.length > 0;

  return (
    <Card>
      <CardContent>
        {!hasExercises ? (
          <ExerciseEmptyState
            hasFilters={
              search !== "" || filter !== "all" || positionId !== "all"
            }
          />
        ) : (
          <div className="flex flex-col gap-4">
            <ExerciseViewTabs
              defaultValue={view}
              tableContent={<ExerciseTable exercises={exercises} />}
              gridContent={<ExerciseGrid exercises={exercises} />}
            />
            <UrlPagination
              pagination={{
                currentPage,
                totalPages,
                totalCount,
                hasNextPage,
                hasPrevPage,
              }}
              itemLabel="esercizio"
              itemLabelPlural="esercizi"
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Empty state component for exercise list
 */
function ExerciseEmptyState({ hasFilters }: { hasFilters: boolean }) {
  return (
    <Empty className="border h-[200px]">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileQuestion />
        </EmptyMedia>
        <EmptyTitle>Nessun esercizio trovato</EmptyTitle>
        <EmptyDescription>
          {hasFilters
            ? "Nessun esercizio trovato con i criteri di ricerca specificati."
            : "Gli esercizi si creano dalla preparazione di una fase. Apri una posizione nel tab Percorso per aggiungerne uno."}
        </EmptyDescription>
      </EmptyHeader>
      {!hasFilters && (
        <EmptyContent>
          <Link
            href={routes.positions()}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Vai alle posizioni
          </Link>
        </EmptyContent>
      )}
    </Empty>
  );
}
