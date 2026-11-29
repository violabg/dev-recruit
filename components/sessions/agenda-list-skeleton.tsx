import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors AgendaList: one card per day group with its rows. */
export function AgendaListSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden>
      <Card>
        <CardHeader>
          <Skeleton className="h-4 w-40" />
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="flex items-center gap-3">
              <Skeleton className="h-3.5 w-10" />
              <Skeleton className="h-3.5 flex-1" />
              <Skeleton className="h-7 w-16" />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
