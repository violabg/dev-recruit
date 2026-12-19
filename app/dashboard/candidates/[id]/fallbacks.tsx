import { FactStripSkeleton } from "@/components/detail-blocks";
import {
  BadgeSkeleton,
  ButtonSkeleton,
  PageHeaderSkeleton,
  TextSkeleton,
} from "@/components/skeletons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChevronRight } from "lucide-react";

/** Mirrors CandidateHeader (PageHeader with the stage badge and the edit action). */
export function CandidateHeaderSkeleton() {
  return (
    <PageHeaderSkeleton
      description="Profilo candidato"
      breadcrumbs={["Candidati", null]}
      info={
        <>
          <BadgeSkeleton className="w-20" />
          <TextSkeleton className="w-44" />
        </>
      }
      actions={<ButtonSkeleton size="sm" className="w-24" />}
    />
  );
}

/** Mirrors CandidateDetailsContent: real labels, skeleton values. */
export function CandidateDetailsSkeleton() {
  return (
    <FactStripSkeleton
      labels={["Email", "Data di nascita", "Curriculum", "Ricontattabile"]}
    />
  );
}

/** Mirrors CandidateApplicationsContent rows (position, date, stage). */
export function CandidateApplicationsSkeleton() {
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>Candidature</CardTitle>
        <ButtonSkeleton size="sm" className="w-44" />
      </CardHeader>
      <CardContent>
        <div className="flex flex-col">
          {Array.from({ length: 2 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 py-2.5">
              <div className="flex-1 min-w-0">
                <TextSkeleton className="w-48 max-w-full h-4" />
                <TextSkeleton className="w-96 max-w-full" />
              </div>
              <BadgeSkeleton className="w-20" />
              <ChevronRight className="size-4 text-muted-foreground" />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
