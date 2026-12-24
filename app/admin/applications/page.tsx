import { routes } from "@/lib/routes";
import { fullName } from "@/lib/presentation/person";
import { SECTIONS } from "@/components/dashboard/sections";
import {
  AdminListPage,
  type AdminListSearchParams,
  defineAdminList,
} from "@/components/admin/admin-list-page";
import { ApplicationStageBadge } from "@/components/applications/application-stage-badge";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getFilteredApplications } from "@/lib/data/applications";

const LIST = defineAdminList({
  title: "Candidature",
  description: "Correggi lo stato di una candidatura o eliminala.",
  section: SECTIONS.adminApplications,
  search: "Cerca per candidato o posizione",
  load: async ({ search, page }) => {
    const { applications: rows, ...pagination } = await getFilteredApplications(
      { search, page, pageSize: DEFAULT_PAGE_SIZE },
    );
    return { rows, pagination };
  },
  columns: [
    {
      header: "Candidato",
      cell: (application) => fullName(application.candidate),
    },
    {
      header: "Posizione",
      cell: (application) => application.position.title,
    },
    {
      header: "Responsabile",
      cell: (application) => application.position.owner.name,
    },
    {
      header: "Stato",
      cell: (application) => (
        <ApplicationStageBadge stage={application.stage} />
      ),
    },
  ],
  hrefFor: (application) => routes.admin.application(application.id),
  labelFor: (application) => fullName(application.candidate),
  emptyText: "Nessuna candidatura trovata",
  itemLabels: ["candidatura", "candidature"],
});

/** Administrators only: every application with its current stage. */
export default function AdminApplicationsPage({
  searchParams,
}: {
  searchParams: AdminListSearchParams;
}) {
  return <AdminListPage list={LIST} searchParams={searchParams} />;
}
