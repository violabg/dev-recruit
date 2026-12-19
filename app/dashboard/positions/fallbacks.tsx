import { PaginationSkeleton, TableSkeleton } from "@/components/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors the filter row: search box, status and responsible selects. */
export function SearchPositionsSkeleton() {
  return (
    <>
      <Skeleton className="flex-1 rounded-lg h-9" />
      <Skeleton className="rounded-lg w-28 h-9" />
      <Skeleton className="rounded-lg w-48 h-9" />
    </>
  );
}

/** Mirrors PositionsTable: table with real headers + UrlPagination. */
export function PositionsSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <TableSkeleton
        rows={5}
        columns={[
          { header: "Titolo" },
          { header: "Stato", cell: "badge" },
          { header: "Responsabile", cell: "muted" },
          { header: "Livello", cell: "badge" },
          { header: "Competenze", cell: "badge" },
          { header: "Data Creazione", cell: "muted" },
          {
            header: "Azioni",
            headClassName: "text-right",
            cell: "action",
            cellClassName: "text-right",
          },
        ]}
      />
      <PaginationSkeleton />
    </div>
  );
}
