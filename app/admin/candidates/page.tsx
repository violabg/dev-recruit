import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { AdminSearch } from "@/components/admin/admin-search";
import { AdminListTable } from "@/components/admin/admin-list-table";
import { AdminListSkeleton } from "@/components/admin/admin-list-skeleton";
import { UrlPagination } from "@/components/ui/url-pagination";
import { requireAdminPage } from "@/lib/auth-server";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getFilteredCandidates } from "@/lib/data/candidates";
import { sectionTrail } from "@/lib/utils/breadcrumbs";
import { connection } from "next/server";
import { Suspense } from "react";

type CandidatesSearchParams = Promise<{ search?: string; page?: string }>;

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
  const page = Math.max(1, Math.floor(Number(params.page)) || 1);

  const data = await getFilteredCandidates({
    search,
    page,
    pageSize: DEFAULT_PAGE_SIZE,
  });

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title="Candidati"
        description="Correggi i dati di un candidato o eliminalo."
        breadcrumbs={sectionTrail(SECTIONS.adminCandidates)}
      />
      <AdminSearch placeholder="Cerca per nome o email" />
      <div className="flex flex-col gap-6">
        <AdminListTable
          rows={data.candidates}
          hrefFor={(candidate) => `/admin/candidates/${candidate.id}`}
          labelFor={(candidate) =>
            `${candidate.firstName} ${candidate.lastName}`.trim()
          }
          emptyText="Nessun candidato trovato"
          columns={[
            {
              header: "Nome",
              cell: (candidate) =>
                `${candidate.firstName} ${candidate.lastName}`.trim(),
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
          ]}
        />
        <UrlPagination
          pagination={{
            currentPage: data.currentPage,
            totalPages: data.totalPages,
            totalCount: data.totalCount,
            hasNextPage: data.hasNextPage,
            hasPrevPage: data.hasPrevPage,
          }}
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
    <Suspense
      fallback={
        <AdminListSkeleton
          title="Candidati"
          description="Correggi i dati di un candidato o eliminalo."
          columns={["Nome", "Email", "Candidature"]}
        />
      }
    >
      <CandidatesContent searchParams={searchParams} />
    </Suspense>
  );
}
