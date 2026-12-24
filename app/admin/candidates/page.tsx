import { routes } from "@/lib/routes";
import { fullName } from "@/lib/presentation/person";
import { SECTIONS } from "@/components/dashboard/sections";
import {
  AdminListPage,
  type AdminListSearchParams,
  defineAdminList,
} from "@/components/admin/admin-list-page";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getFilteredCandidates } from "@/lib/data/candidates";

const LIST = defineAdminList({
  title: "Candidati",
  description: "Correggi i dati di un candidato o eliminalo.",
  section: SECTIONS.adminCandidates,
  search: "Cerca per nome o email",
  load: async ({ search, page }) => {
    const { candidates: rows, ...pagination } = await getFilteredCandidates({
      search,
      page,
      pageSize: DEFAULT_PAGE_SIZE,
    });
    return { rows, pagination };
  },
  columns: [
    {
      header: "Nome",
      cell: (candidate) => fullName(candidate),
    },
    {
      header: "Email",
      cell: (candidate) => candidate.email,
    },
    {
      header: "Candidature",
      cell: (candidate) => candidate.applications.length,
      alignRight: true,
    },
  ],
  hrefFor: (candidate) => routes.admin.candidate(candidate.id),
  labelFor: (candidate) => fullName(candidate),
  emptyText: "Nessun candidato trovato",
  itemLabels: ["candidato", "candidati"],
});

/** Administrators only: every candidate with the number of applications. */
export default function AdminCandidatesPage({
  searchParams,
}: {
  searchParams: AdminListSearchParams;
}) {
  return <AdminListPage list={LIST} searchParams={searchParams} />;
}
