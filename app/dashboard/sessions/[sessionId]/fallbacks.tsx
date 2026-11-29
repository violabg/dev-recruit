import { PageHeaderSkeleton, TextSkeleton } from "@/components/skeletons";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function SessionPageSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeaderSkeleton />
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-40" />
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <TextSkeleton className="w-full" />
          <TextSkeleton className="w-2/3" />
        </CardContent>
      </Card>
    </div>
  );
}

export function SessionFeedbackSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <TextSkeleton className="w-64" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}
