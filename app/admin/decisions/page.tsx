import { routes } from "@/lib/routes";
import { formatDate } from "@/lib/utils/dates";
import { SECTIONS } from "@/components/dashboard/sections";
import {
  AdminListPage,
  type AdminListSearchParams,
  defineAdminList,
} from "@/components/admin/admin-list-page";
import { DECISION_OUTCOME_LABEL } from "@/lib/presentation/decision";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getDecidedApplications } from "@/lib/data/applications";

function decisionLabel(value: string): string {
  return (
    DECISION_OUTCOME_LABEL[value as keyof typeof DECISION_OUTCOME_LABEL] ??
    value
  );
}

const LIST = defineAdminList({
  title: "Decisioni",
  description: "Correggi o annulla un esito registrato.",
  section: SECTIONS.adminDecisions,
  search: "Cerca per candidato o posizione",
  load: async ({ search, page }) => {
    const { applications: rows, ...pagination } = await getDecidedApplications({
      search,
      page,
      pageSize: DEFAULT_PAGE_SIZE,
    });
    return { rows, pagination };
  },
  columns: [
    {
      header: "Candidato",
      cell: (application) => application.candidateName,
    },
    {
      header: "Posizione",
      cell: (application) => application.positionTitle,
    },
    {
      header: "Esito",
      cell: (application) => decisionLabel(application.decision),
    },
    {
      header: "Deciso da",
      cell: (application) => application.decidedByName ?? "—",
    },
    {
      header: "Data",
      cell: (application) =>
        application.decidedAt ? formatDate(application.decidedAt) : "—",
    },
  ],
  hrefFor: (application) => routes.admin.decision(application.id),
  labelFor: (application) => application.candidateName,
  emptyText: "Nessuna decisione registrata",
  itemLabels: ["decisione", "decisioni"],
});

/** Administrators only: every application with a recorded decision. */
export default function AdminDecisionsPage({
  searchParams,
}: {
  searchParams: AdminListSearchParams;
}) {
  return <AdminListPage list={LIST} searchParams={searchParams} />;
}
