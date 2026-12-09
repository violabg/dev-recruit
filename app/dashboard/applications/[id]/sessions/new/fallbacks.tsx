import {
  ButtonSkeleton,
  PageHeaderSkeleton,
  TextSkeleton,
} from "@/components/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Mirrors the scheduling page: band with the phrase line, then the date and
 * duration row, the meeting link, the interviewers and the submit button.
 */
export function NewSessionSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeaderSkeleton title="Pianifica sessione" description />

      <div className="flex flex-col gap-6 w-full max-w-3xl">
        <div className="gap-4 grid @3xl/page:grid-cols-[1fr_10rem]">
          <div className="flex flex-col gap-2">
            <TextSkeleton className="w-20" />
            <Skeleton className="rounded-lg w-full h-9" />
          </div>
          <div className="flex flex-col gap-2">
            <TextSkeleton className="w-24" />
            <Skeleton className="rounded-lg w-full h-9" />
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <TextSkeleton className="w-32" />
          <Skeleton className="rounded-lg w-full h-9" />
        </div>

        <div className="flex flex-col gap-2">
          <TextSkeleton className="w-28" />
          <Skeleton className="rounded-lg w-full h-9" />
        </div>

        <div className="flex flex-col gap-3">
          <TextSkeleton className="w-full max-w-md" />
          <ButtonSkeleton size="sm" className="w-24" />
        </div>
      </div>
    </div>
  );
}
