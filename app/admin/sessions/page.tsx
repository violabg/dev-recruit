import { Badge } from "@/components/ui/badge";
import { routes } from "@/lib/routes";
import { formatDateTime } from "@/lib/utils/dates";
import { SECTIONS } from "@/components/dashboard/sections";
import {
  AdminListPage,
  type AdminListSearchParams,
  defineAdminList,
} from "@/components/admin/admin-list-page";
import { SESSION_STATUS_PRESENTATION } from "@/lib/presentation/session";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getAdminSessions } from "@/lib/data/sessions";

const LIST = defineAdminList({
  title: "Sessioni",
  description: "Correggi data, durata, link e stato di una sessione.",
  section: SECTIONS.adminSessions,
  search: "Cerca per candidato o posizione",
  load: async ({ search, page }) => {
    const { sessions: rows, ...pagination } = await getAdminSessions({
      search,
      page,
      pageSize: DEFAULT_PAGE_SIZE,
    });
    return { rows, pagination };
  },
  columns: [
    {
      header: "Candidato",
      cell: (session) => session.candidateName,
    },
    {
      header: "Posizione",
      cell: (session) => session.positionTitle,
    },
    {
      header: "Data",
      cell: (session) => formatDateTime(session.scheduledAt),
    },
    {
      header: "Stato",
      cell: (session) => {
        const status = SESSION_STATUS_PRESENTATION[session.status];
        return <Badge className={status.badge}>{status.label}</Badge>;
      },
    },
    {
      header: "Intervistatori",
      cell: (session) => session.interviewerNames.join(", "),
    },
  ],
  hrefFor: (session) => routes.admin.session(session.id),
  labelFor: (session) => session.candidateName,
  emptyText: "Nessuna sessione trovata",
  itemLabels: ["sessione", "sessioni"],
});

/** Administrators only: every session (today's sessions) with its panel. */
export default function AdminSessionsPage({
  searchParams,
}: {
  searchParams: AdminListSearchParams;
}) {
  return <AdminListPage list={LIST} searchParams={searchParams} />;
}
