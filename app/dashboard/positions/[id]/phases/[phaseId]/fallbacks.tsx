import {
  ButtonSkeleton,
  PageHeaderSkeleton,
  TextSkeleton,
} from "@/components/skeletons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ActionBar, WorkSection } from "@/components/work-section";

/** Mirrors the numbered items of the checklist and of the questions. */
function ItemsSkeleton({ rows }: { rows: number }) {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-start gap-2">
          <span className="pt-2 w-6 text-muted-foreground text-sm tabular-nums">
            {i + 1}.
          </span>
          <Skeleton className="flex-1 rounded-lg h-16" />
          <ButtonSkeleton size="icon" />
        </div>
      ))}
      <ButtonSkeleton size="sm" className="w-32" />
    </div>
  );
}

/**
 * Mirrors the preparation page: header, then the requirements bar with the
 * numbered sections, and the side column with who is in the phase.
 */
export function PhasePreparationSkeleton() {
  return (
    <div className="flex flex-col">
      <PageHeaderSkeleton
        description
        breadcrumbs={["Posizioni", null, "Percorso", null]}
        actions={
          <>
            <ButtonSkeleton size="sm" className="w-32" />
            <ButtonSkeleton size="sm" className="w-32" />
          </>
        }
      />

      <div className="flex flex-wrap items-start gap-8">
        <div className="flex flex-col flex-[999_1_36rem] gap-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-band p-4">
            <div>
              <TextSkeleton lineClassName="h-6" className="w-44 h-4" />
              <TextSkeleton className="w-64" />
            </div>
            <ButtonSkeleton size="sm" className="w-60" />
          </div>
          <div className="grid gap-4 @6xl/page:grid-cols-2">
            <WorkSection
              tone="active"
              title="1. Checklist di valutazione"
              description={<TextSkeleton className="w-64 max-w-full" />}
            >
              <ItemsSkeleton rows={3} />
            </WorkSection>
            <WorkSection
              tone="active"
              title="2. Traccia domande del colloquio"
              description={<TextSkeleton className="w-64 max-w-full" />}
            >
              <ItemsSkeleton rows={3} />
            </WorkSection>
          </div>
          <WorkSection
            tone="active"
            title="3. Intervistatori predefiniti"
            description={<TextSkeleton className="w-96 max-w-full" />}
          >
            <Skeleton className="rounded-lg w-full h-9" />
          </WorkSection>
          <ActionBar hint={<TextSkeleton className="w-80 max-w-full" />}>
            <ButtonSkeleton className="w-36" />
            <ButtonSkeleton className="w-40" />
          </ActionBar>
          <Card className="border-s-4 border-s-section-exercises">
            <CardHeader>
              <CardTitle>Esercizio pratico (facoltativo)</CardTitle>
            </CardHeader>
            <CardContent>
              <TextSkeleton className="w-60" />
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-[1_1_16rem] flex-col gap-4">
          <Card>
            <CardHeader>
              <TextSkeleton lineClassName="h-7" className="w-32 h-5" />
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {Array.from({ length: 2 }, (_, i) => (
                <div key={i}>
                  <TextSkeleton className="w-32" />
                  <TextSkeleton lineClassName="h-4" className="w-24 h-3" />
                </div>
              ))}
            </CardContent>
          </Card>
          <p className="pl-3 border-primary border-l-2 text-muted-foreground text-sm">
            La preparazione è la stessa per tutti i candidati della fase: le
            domande su un solo candidato vanno nella sua sessione.
          </p>
        </div>
      </div>
    </div>
  );
}
