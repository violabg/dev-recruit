import { routes } from "@/lib/routes";
import { formatDate } from "@/lib/utils/dates";
import { SECTIONS } from "@/components/dashboard/sections";
import {
  AdminListPage,
  type AdminListSearchParams,
  defineAdminList,
} from "@/components/admin/admin-list-page";
import {
  PHASE_TYPE_LABEL,
  UNPREPARED_PHASE_LABEL,
} from "@/lib/presentation/phase";
import { getPositionStatusPresentation } from "@/lib/presentation/position-status";
import { cn } from "cn";
import { getAllPositions } from "@/lib/data/positions";
import { paginate } from "@/lib/data/pagination";

const BADGE_CLASS = "rounded-full px-2 py-1 text-xs font-medium";

const LIST = defineAdminList({
  title: "Posizioni",
  description: "Correggi o elimina una posizione e il suo percorso.",
  section: SECTIONS.adminPositions,
  search: "Cerca per titolo",
  load: async ({ search, page }) => {
    const positions = await getAllPositions();
    const { rows, ...pagination } = paginate(
      search
        ? positions.filter((position) =>
            position.title.toLowerCase().includes(search.toLowerCase()),
          )
        : positions,
      page,
    );
    return { rows, pagination };
  },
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
          <span className="text-muted-foreground text-sm">Nessuna fase</span>
        ),
    },
    {
      header: "Stato",
      cell: (position) => {
        const status = getPositionStatusPresentation(position.status);
        return (
          <span className={cn(BADGE_CLASS, status.badge)}>{status.label}</span>
        );
      },
    },
    {
      header: "Creata il",
      cell: (position) => formatDate(position.createdAt),
    },
  ],
  hrefFor: (position) => routes.admin.position(position.id),
  labelFor: (position) => position.title,
  emptyText: "Nessuna posizione trovata",
  itemLabels: ["posizione", "posizioni"],
});

/** Administrators only: every position with its phases. */
export default function AdminPositionsPage({
  searchParams,
}: {
  searchParams: AdminListSearchParams;
}) {
  return <AdminListPage list={LIST} searchParams={searchParams} />;
}
