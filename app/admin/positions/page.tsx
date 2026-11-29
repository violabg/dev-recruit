import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { AdminSearch } from "@/components/admin/admin-search";
import { AdminListTable } from "@/components/admin/admin-list-table";
import { AdminListSkeleton } from "@/components/admin/admin-list-skeleton";
import {
  PHASE_TYPE_LABEL,
  UNPREPARED_PHASE_LABEL,
} from "@/components/positions/phase-presentation";
import { getPositionStatusPresentation } from "@/components/positions/position-status";
import { cn } from "cn";
import { UrlPagination } from "@/components/ui/url-pagination";
import { requireAdminPage } from "@/lib/auth-server";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getAllPositions } from "@/lib/data/positions";
import { sectionTrail } from "@/lib/utils/breadcrumbs";
import { connection } from "next/server";
import { Suspense } from "react";

type PositionsSearchParams = Promise<{ search?: string; page?: string }>;

const BADGE_CLASS = "rounded-full px-2 py-1 text-xs font-medium";

async function PositionsContent({
  searchParams,
}: {
  searchParams: PositionsSearchParams;
}) {
  const params = await searchParams;
  await connection();
  await requireAdminPage();

  const search = params.search?.trim();
  const page = Math.max(1, Math.floor(Number(params.page)) || 1);

  const positions = await getAllPositions();
  const filtered = search
    ? positions.filter((position) =>
        position.title.toLowerCase().includes(search.toLowerCase()),
      )
    : positions;

  const totalCount = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / DEFAULT_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const rows = filtered.slice(
    (currentPage - 1) * DEFAULT_PAGE_SIZE,
    currentPage * DEFAULT_PAGE_SIZE,
  );

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title="Posizioni"
        description="Correggi o elimina una posizione e il suo percorso."
        breadcrumbs={sectionTrail(SECTIONS.adminPositions)}
      />
      <AdminSearch placeholder="Cerca per titolo" />
      <div className="flex flex-col gap-6">
        <AdminListTable
          rows={rows}
          hrefFor={(position) => `/admin/positions/${position.id}`}
          labelFor={(position) => position.title}
          emptyText="Nessuna posizione trovata"
          columns={[
            {
              header: "Titolo",
              cell: (position) => position.title,
            },
            {
              header: "Fasi",
              cell: (position) =>
                position.phases.length > 0 ? (
                  <div className="flex flex-col gap-1">
                    {position.phases.map((phase) => (
                      <span key={phase.id} className="text-sm">
                        {phase.name} · {PHASE_TYPE_LABEL[phase.type]}
                        {!phase.isPrepared && (
                          <span className="text-warning">
                            {" "}
                            · {UNPREPARED_PHASE_LABEL}
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-muted-foreground text-sm">
                    Nessuna fase
                  </span>
                ),
            },
            {
              header: "Stato",
              cell: (position) => {
                const status = getPositionStatusPresentation(position.status);
                return (
                  <span className={cn(BADGE_CLASS, status.badge)}>
                    {status.label}
                  </span>
                );
              },
            },
            {
              header: "Creata il",
              cell: (position) =>
                new Date(position.createdAt).toLocaleDateString("it-IT"),
            },
          ]}
        />
        <UrlPagination
          pagination={{
            currentPage,
            totalPages,
            totalCount,
            hasNextPage: currentPage < totalPages,
            hasPrevPage: currentPage > 1,
          }}
          itemLabel="posizione"
          itemLabelPlural="posizioni"
        />
      </div>
    </div>
  );
}

export default function AdminPositionsPage({
  searchParams,
}: {
  searchParams: PositionsSearchParams;
}) {
  return (
    <Suspense
      fallback={
        <AdminListSkeleton
          title="Posizioni"
          description="Correggi o elimina una posizione e il suo percorso."
          columns={["Titolo", "Fasi", "Stato", "Creata il"]}
        />
      }
    >
      <PositionsContent searchParams={searchParams} />
    </Suspense>
  );
}
