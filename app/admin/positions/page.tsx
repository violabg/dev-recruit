import { routes } from "@/lib/routes";
import { formatDate } from "@/lib/utils/dates";
import { SECTIONS } from "@/components/dashboard/sections";
import { AdminListTable } from "@/components/admin/admin-list-table";
import {
  AdminListFallback,
  AdminListHeader,
  defineAdminList,
} from "@/components/admin/admin-list-page";
import {
  PHASE_TYPE_LABEL,
  UNPREPARED_PHASE_LABEL,
} from "@/lib/presentation/phase";
import { getPositionStatusPresentation } from "@/lib/presentation/position-status";
import { cn } from "cn";
import { UrlPagination } from "@/components/ui/url-pagination";
import { requireAdminPage } from "@/lib/auth-server";
import { getAllPositions } from "@/lib/data/positions";
import { connection } from "next/server";
import { Suspense } from "react";
import { paginate, parsePageParam } from "@/lib/data/pagination";

type PositionsSearchParams = Promise<{ search?: string; page?: string }>;

const BADGE_CLASS = "rounded-full px-2 py-1 text-xs font-medium";

const LIST = defineAdminList<Awaited<ReturnType<typeof getAllPositions>>[number]>({
  title: "Posizioni",
  description: "Correggi o elimina una posizione e il suo percorso.",
  section: SECTIONS.adminPositions,
  search: "Cerca per titolo",
  columns: [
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
        formatDate(position.createdAt),
    },
  ],
});

async function PositionsContent({
  searchParams,
}: {
  searchParams: PositionsSearchParams;
}) {
  const params = await searchParams;
  await connection();
  await requireAdminPage();

  const search = params.search?.trim();
  const page = parsePageParam(params.page);

  const positions = await getAllPositions();
  const filtered = search
    ? positions.filter((position) =>
        position.title.toLowerCase().includes(search.toLowerCase()),
      )
    : positions;

  const { rows, ...meta } = paginate(filtered, page);

  return (
    <div className="flex flex-col gap-6 w-full">
      <AdminListHeader list={LIST} />
      <div className="flex flex-col gap-6">
        <AdminListTable
          rows={rows}
          hrefFor={(position) => routes.admin.position(position.id)}
          labelFor={(position) => position.title}
          emptyText="Nessuna posizione trovata"
          columns={LIST.columns}
        />
        <UrlPagination
          pagination={meta}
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
    <Suspense fallback={<AdminListFallback list={LIST} />}>
      <PositionsContent searchParams={searchParams} />
    </Suspense>
  );
}
