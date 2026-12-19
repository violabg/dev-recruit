import {
  BadgeSkeleton,
  ButtonSkeleton,
  QueueListSkeleton,
  TextSkeleton,
} from "@/components/skeletons";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Sessions of each day card */
const DAY_ROWS = [2, 1];

/**
 * Mirrors the body of the agenda: the phases to schedule (AgendaToSchedule),
 * the "Solo i miei" toggle and one card per day (AgendaList).
 */
export function AgendaListSkeleton() {
  return (
    <>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <TextSkeleton lineClassName="h-6" className="w-36 h-4" />
          <TextSkeleton className="w-96 max-w-full" />
        </div>
        <QueueListSkeleton rows={2} />
      </div>

      <div className="flex items-center gap-2">
        <Skeleton className="rounded-full w-8 h-[18px]" />
        <TextSkeleton className="w-20" />
      </div>

      <div className="flex flex-col gap-6">
        {DAY_ROWS.map((rows, day) => (
          <Card key={day}>
            <CardHeader>
              <TextSkeleton lineClassName="h-7" className="w-32 h-5" />
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col divide-y">
                {Array.from({ length: rows }, (_, row) => (
                  <li
                    key={row}
                    className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 @5xl/page:flex-row @5xl/page:items-center"
                  >
                    <TextSkeleton
                      lineClassName="h-5 w-14 shrink-0"
                      className="w-11"
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <TextSkeleton className="w-72 max-w-full h-4" />
                      <TextSkeleton className="w-44 max-w-full" />
                      <TextSkeleton className="w-80 max-w-full" />
                    </div>
                    <div className="flex items-center gap-2">
                      <BadgeSkeleton className="w-20" />
                      <ButtonSkeleton size="sm" className="w-14" />
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
