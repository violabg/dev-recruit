import { StationLine } from "@/components/flow";
import {
  ButtonSkeleton,
  PageHeaderSkeleton,
  QueueListSkeleton,
  TextSkeleton,
} from "@/components/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

/** Rows of each stop; 0 is a clear stop, a single line. */
const STOP_ROWS = [2, 0, 2, 1, 0];

/**
 * Suspense fallback of the home "Le mie azioni": header band with the queue
 * counts, then the stops on their line. The queues depend on the actor, so
 * their titles stay placeholders.
 */
export function ActionCenterSkeleton() {
  return (
    <div className="flex flex-col">
      <PageHeaderSkeleton
        title="Le mie azioni"
        description
        actions={<ButtonSkeleton className="w-36" />}
      >
        <div className="gap-x-3 gap-y-4 grid grid-cols-2 @2xl/page:grid-cols-3 @5xl/page:grid-cols-5">
          {STOP_ROWS.map((_, index) => (
            <div key={index} className="flex flex-col gap-2">
              <span className="bg-track-rail rounded-full h-1" />
              <div className="flex items-center gap-2 h-7">
                <Skeleton className="w-4 h-5" />
                <Skeleton className="w-28 h-3.5" />
              </div>
            </div>
          ))}
        </div>
      </PageHeaderSkeleton>

      <StationLine>
        {STOP_ROWS.map((rows, index) => (
          <li key={index} className="relative pl-11">
            <span
              aria-hidden
              className="top-0.5 left-0 absolute bg-background border-4 border-track-rail rounded-full size-[22px]"
            />
            <TextSkeleton
              lineClassName={rows > 0 ? "mb-2 h-7" : "h-7"}
              className={rows > 0 ? "w-48 h-5" : "w-64 h-4"}
            />
            {rows > 0 && <QueueListSkeleton rows={rows} />}
          </li>
        ))}
      </StationLine>
    </div>
  );
}
