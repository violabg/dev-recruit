import { PageHeaderSkeleton, TextSkeleton } from "@/components/skeletons";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Suspense fallback of the home "Le mie azioni": header band with its summary
 * strip and two queue cards. No real data and no text of its own.
 */
export function ActionCenterSkeleton() {
  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeaderSkeleton description>
        <div className="flex flex-wrap items-center gap-2 mt-3">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="rounded-full w-24 h-6" />
          ))}
        </div>
      </PageHeaderSkeleton>
      {Array.from({ length: 2 }, (_, card) => (
        <Card key={card}>
          <CardContent className="flex flex-col gap-3">
            {Array.from({ length: 3 }, (_, row) => (
              <TextSkeleton key={row} className="w-full" />
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
