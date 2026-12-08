import { routes } from "@/lib/routes";
import { fullName } from "@/lib/presentation/person";
import { SECTIONS } from "@/components/dashboard/sections";
import { AdminListTable } from "@/components/admin/admin-list-table";
import {
  AdminListFallback,
  AdminListHeader,
  defineAdminList,
} from "@/components/admin/admin-list-page";
import { UrlPagination } from "@/components/ui/url-pagination";
import { requireAdminPage } from "@/lib/auth-server";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getFilteredCandidates } from "@/lib/data/candidates";
import { connection } from "next/server";
import { Suspense } from "react";
import { parsePageParam } from "@/lib/data/pagination";

type CandidatesSearchParams = Promise<{ search?: string; page?: string }>;

const LIST = defineAdminList<Awaited<ReturnType<typeof getFilteredCandidates>>["candidates"][number]>({
  title: "Candidati",
  description: "Correggi i dati di un candidato o eliminalo.",
  section: SECTIONS.adminCandidates,
  search: "Cerca per nome o email",
  columns: [
    {
      header: "Nome",
      cell: (candidate) =>
        fullName(candidate),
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
});

/** Administrators only: every candidate with the number of applications. */
async function CandidatesContent({
  searchParams,
}: {
  searchParams: CandidatesSearchParams;
}) {
  const params = await searchParams;
  await connection();
  await requireAdminPage();

  const search = params.search?.trim();
  const page = parsePageParam(params.page);

  const data = await getFilteredCandidates({
    search,
    page,
    pageSize: DEFAULT_PAGE_SIZE,
  });

  return (
    <div className="flex flex-col gap-6 w-full">
      <AdminListHeader list={LIST} />
      <div className="flex flex-col gap-6">
        <AdminListTable
          rows={data.candidates}
          hrefFor={(candidate) => routes.admin.candidate(candidate.id)}
          labelFor={(candidate) =>
            fullName(candidate)
          }
          emptyText="Nessun candidato trovato"
          columns={LIST.columns}
        />
        <UrlPagination
          pagination={data}
          itemLabel="candidato"
          itemLabelPlural="candidati"
        />
      </div>
    </div>
  );
}

export default function AdminCandidatesPage({
  searchParams,
}: {
  searchParams: CandidatesSearchParams;
}) {
  return (
    <Suspense fallback={<AdminListFallback list={LIST} />}>
      <CandidatesContent searchParams={searchParams} />
    </Suspense>
  );
}
