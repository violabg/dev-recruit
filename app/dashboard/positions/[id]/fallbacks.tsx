import {
  BadgeSkeleton,
  ButtonSkeleton,
  PageHeaderSkeleton,
  TextSkeleton,
} from "@/components/skeletons";
import { ResponsibleLabelSkeleton } from "@/components/people/person-label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Stations of the path and columns of the board: Triage, phases, Chiuse. */
const PATH_STATIONS = 5;

/** Mirrors PositionHeader: trail, title, facts, actions and the path track. */
export function PositionHeaderSkeleton() {
  return (
    <PageHeaderSkeleton
      breadcrumbs={["Posizioni", null]}
      info={
        <>
          <BadgeSkeleton className="w-16" />
          <ResponsibleLabelSkeleton className="text-sm" />
          <TextSkeleton className="w-16" />
          <TextSkeleton className="w-36" />
        </>
      }
      actions={<PositionActionsSkeleton />}
    >
      <PositionPathTrackSkeleton />
    </PageHeaderSkeleton>
  );
}

/** Mirrors the actions of PositionHeader: status, form link, edit. */
export function PositionActionsSkeleton() {
  return (
    <>
      <ButtonSkeleton size="sm" className="w-20" />
      <ButtonSkeleton size="sm" className="w-28" />
      <ButtonSkeleton size="sm" className="w-24" />
    </>
  );
}

/** Mirrors PositionPathTrack: nodes on the rail, name and count under each. */
function PositionPathTrackSkeleton() {
  return (
    <div
      aria-hidden
      className="grid overflow-x-auto"
      style={{
        gridTemplateColumns: `repeat(${PATH_STATIONS}, minmax(7rem, 1fr))`,
      }}
    >
      {Array.from({ length: PATH_STATIONS }, (_, i) => (
        <div key={i} className="relative flex flex-col items-start gap-1.5">
          {i < PATH_STATIONS - 1 && (
            <span className="top-[9px] left-[11px] absolute bg-track-rail rounded-full w-full h-1" />
          )}
          <span className="z-10 bg-band border-4 border-track-rail rounded-full size-[22px]" />
          <TextSkeleton className="w-24" />
          <TextSkeleton lineClassName="h-4" className="w-16 h-3" />
        </div>
      ))}
    </div>
  );
}

/** Mirrors PositionTabs on its first tab: the tab list, then the board. */
export function PositionTabsSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-4 h-8">
        {["w-20", "w-16", "w-16"].map((width, i) => (
          <Skeleton key={i} className={`h-4 ${width}`} />
        ))}
      </div>
      <div className="flex flex-col gap-4 pt-4">
        <PositionSelectionSkeleton />
      </div>
    </div>
  );
}

/** Mirrors PositionDetailsContent: description card | skills cards. */
export function PositionDetailsSkeleton() {
  return (
    <div className="gap-4 grid @3xl/page:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Descrizione</CardTitle>
        </CardHeader>
        <CardContent>
          <div>
            <TextSkeleton lineClassName="h-6" className="w-full h-4" />
            <TextSkeleton lineClassName="h-6" className="w-full h-4" />
            <TextSkeleton lineClassName="h-6" className="w-11/12 h-4" />
            <TextSkeleton lineClassName="h-6" className="w-3/4 h-4" />
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Competenze tecniche</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {["w-16", "w-20", "w-14", "w-24", "w-16"].map((w, i) => (
                <BadgeSkeleton key={i} className={w} />
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Soft skills</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {["w-20", "w-24", "w-16"].map((w, i) => (
                <BadgeSkeleton key={i} className={w} />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/** Mirrors PositionPhasesEditor: the numbered phases with their chips and actions. */
export function PositionPathSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <ol className="bg-card border rounded-xl divide-y">
        {Array.from({ length: 3 }, (_, i) => (
          <li
            key={i}
            className="items-start gap-x-4 gap-y-3 grid grid-cols-[auto_minmax(0,1fr)] @2xl/page:grid-cols-[auto_minmax(0,1fr)_auto] p-4"
          >
            <span className="flex size-7 items-center justify-center rounded-full bg-primary/10 font-display font-bold text-primary-ink tabular-nums">
              {i + 1}
            </span>
            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <TextSkeleton lineClassName="h-7" className="w-40 h-5" />
                <BadgeSkeleton />
              </div>
              <div className="flex flex-wrap gap-1.5">
                <BadgeSkeleton className="w-28" />
                <BadgeSkeleton className="w-28" />
                <BadgeSkeleton className="w-32" />
                <BadgeSkeleton className="w-28" />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1 col-start-2 @2xl/page:col-start-3">
              <ButtonSkeleton className="w-36" />
              {Array.from({ length: 4 }, (_, b) => (
                <ButtonSkeleton key={b} size="icon" />
              ))}
            </div>
          </li>
        ))}
      </ol>
      <div className="rounded-xl border border-dashed bg-card/60 p-4">
        <p className="mb-3 text-sm font-medium text-foreground">
          Aggiungi una fase al percorso
        </p>
        <div className="flex flex-col gap-3 @2xl/page:flex-row @2xl/page:items-end">
          <Skeleton className="h-9 flex-1 rounded-md" />
          <Skeleton className="h-9 @2xl/page:w-52 rounded-md" />
          <ButtonSkeleton className="w-32" />
        </div>
      </div>
    </div>
  );
}

/** Mirrors Selection: heading, actions and the columns of the board. */
export function PositionSelectionSkeleton() {
  return (
    <>
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="font-display font-bold text-heading text-xl tracking-[-0.02em]">
          Candidati
        </h2>
        <div className="flex flex-wrap gap-2">
          <ButtonSkeleton size="sm" className="w-36" />
          <ButtonSkeleton size="sm" className="w-36" />
          <ButtonSkeleton size="sm" className="w-36" />
        </div>
      </div>
      <div className="flex gap-3 pb-2 overflow-x-auto">
        {Array.from({ length: PATH_STATIONS }, (_, i) => (
          <div
            key={i}
            className="flex flex-col gap-3 flex-1 bg-muted/40 p-3 rounded-xl min-w-60 @3xl/page:min-w-44"
          >
            <TextSkeleton lineClassName="h-6" className="w-28 h-4" />
            {Array.from({ length: i % 2 === 0 ? 2 : 1 }, (_, card) => (
              <div
                key={card}
                className="flex flex-col gap-1 bg-card p-3 border rounded-lg"
              >
                <TextSkeleton className="w-36 h-4" />
                <TextSkeleton lineClassName="h-4" className="w-24 h-3" />
                <TextSkeleton lineClassName="h-4" className="w-40 h-3" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}
