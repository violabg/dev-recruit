import {
  BadgeSkeleton,
  FilterBarSkeleton,
  PaginationSkeleton,
  TableSkeleton,
  TextSkeleton,
} from "@/components/skeletons";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors SearchAndFilterCandidates: search + stage, position, sort. */
export const FiltersSkeleton = () => (
  <FilterBarSkeleton selects={["w-36", "w-44", "w-36"]} />
);

/** Mirrors CandidatesRuntimeSection (table view, the default). */
export const CandidatesListSkeleton = () => (
  <Card>
    <CardContent>
      <div className="flex flex-col gap-4">
        <div className="w-full">
          <div className="flex justify-between items-center">
            {/* TabsList h-8: "Tabella" / "Griglia" */}
            <Skeleton className="rounded-lg w-40 h-8" />
          </div>
          <div className="pt-4">
            <TableSkeleton
              rows={5}
              columns={[
                {
                  header: "Nome",
                  headClassName: "w-[250px]",
                },
                { header: "Email", cell: "muted" },
                {
                  header: "Posizione",
                  content: (
                    <div className="flex items-center gap-2">
                      <TextSkeleton className="w-36" />
                      <BadgeSkeleton className="w-20" />
                    </div>
                  ),
                },
                { header: "Data", cell: "muted" },
                {
                  header: "Azioni",
                  headClassName: "text-right",
                  cell: "action",
                  cellClassName: "text-right",
                },
              ]}
            />
          </div>
        </div>
        <PaginationSkeleton />
      </div>
    </CardContent>
  </Card>
);
