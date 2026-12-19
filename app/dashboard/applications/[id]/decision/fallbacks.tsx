import { PageHeaderSkeleton, TextSkeleton } from "@/components/skeletons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Mirrors the decision page: band with the candidate context, then the phase
 * outcomes card and the decision card or form.
 */
export function DecisionPageSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeaderSkeleton 
        title="Decisione"
        description
        breadcrumbs={["Posizioni", null, null, "Decisione"]}
      />

      <Card>
        <CardHeader>
          <CardTitle>Esito delle fasi</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-2">
            {Array.from({ length: 4 }, (_, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-2 border-b pb-3 last:border-0">
                <TextSkeleton className="w-40" />
                <TextSkeleton className="w-24" />
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <TextSkeleton className="w-48" />
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Skeleton className="rounded-lg w-full h-9" />
          <Skeleton className="rounded-lg w-full h-24" />
          <Skeleton className="rounded-lg w-24 h-9" />
        </CardContent>
      </Card>
    </div>
  );
}
