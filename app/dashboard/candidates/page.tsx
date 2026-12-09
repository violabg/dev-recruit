import { routes } from "@/lib/routes";
import { SearchAndFilterCandidates } from "@/components/candidates/search-and-filter-candidates";
import PageHeader from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";

import { getPositionItemsForSelect } from "@/lib/data/positions";
import { Plus } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { CandidatesListSkeleton, FiltersSkeleton } from "./fallbacks";
import { CandidatesRuntimeSection } from "./runtime-section";

export type CandidatesSearchParams = Promise<{
  search?: string;
  stage?: string;
  position?: string;
  sort?: string;
  view?: string;
  page?: string;
  pageSize?: string;
}>;

export default async function CandidatesPage({
  searchParams,
}: {
  searchParams: CandidatesSearchParams;
}) {
  const positionItems = await getPositionItemsForSelect();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Candidati"
        description="Archivio di tutti i candidati e delle loro candidature"
        actionBtns={
          <Link
            href={routes.newCandidate()}
            className={buttonVariants({ variant: "default", size: "sm" })}
          >
            <Plus className="mr-1 size-4" />
            Nuovo candidato
          </Link>
        }
      />

      <div className="flex flex-col gap-6">
        <Suspense fallback={<FiltersSkeleton />}>
          <SearchAndFilterCandidates positionItems={positionItems} />
        </Suspense>

        <Suspense fallback={<CandidatesListSkeleton />}>
          <CandidatesRuntimeSection searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
