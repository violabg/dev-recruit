import { FactStripSkeleton } from "@/components/detail-blocks";
import {
  BadgeSkeleton,
  ButtonSkeleton,
  PageHeaderSkeleton,
  TextSkeleton,
} from "@/components/skeletons";
import { Card, CardContent } from "@/components/ui/card";

/**
 * Mirrors ExerciseHeader: PageHeader with position badge, level, time and date, and
 * ExerciseDetailActionsClient (Modifica, Elimina —
 * all size "sm", h-7).
 */
export function ExerciseHeaderSkeleton() {
  return (
    <PageHeaderSkeleton
      breadcrumbs={["Esercizi", null]}
      info={
        <>
          <BadgeSkeleton className="w-28" />
          <TextSkeleton className="w-16" />
          <TextSkeleton className="w-20" />
          <TextSkeleton className="w-36" />
        </>
      }
      actions={
        <>
          <ButtonSkeleton size="sm" className="w-24" />
          <ButtonSkeleton size="sm" />
        </>
      }
    />
  );
}

/** Mirrors ExerciseQuestionsContent cards (multiple-choice shape, the most common). */
export function ExerciseQuestionsTabSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      {Array.from({ length: 3 }, (_, i) => (
        <Card key={i}>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 font-display font-bold text-muted-foreground text-sm tabular-nums">
                {i + 1}.
              </span>
              <div className="flex flex-col flex-1 gap-2 min-w-0">
                <TextSkeleton lineClassName="h-4" className="w-28 h-3" />
                <TextSkeleton lineClassName="h-6" className="w-full max-w-2xl h-4" />
              </div>
              {/* SaveFavoriteButton: ghost, size sm */}
              <ButtonSkeleton size="sm" className="w-9" />
            </div>
            <div className="flex flex-col gap-2">
              {Array.from({ length: 4 }, (_, o) => (
                <div
                  key={o}
                  className="flex items-center gap-2 p-2 border rounded-md"
                >
                  <span className="border rounded-full size-5 shrink-0" />
                  <TextSkeleton className="w-64 max-w-full" />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

/** Mirrors ExerciseSettingsContent: real labels, skeleton values. */
export function ExerciseSettingsTabSkeleton() {
  return (
    <FactStripSkeleton
      labels={["Posizione", "Livello", "Limite di tempo", "Domande"]}
    />
  );
}
