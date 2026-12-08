import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { AdminSearch } from "@/components/admin/admin-search";
import { AdminListTable } from "@/components/admin/admin-list-table";
import { AdminListSkeleton } from "@/components/admin/admin-list-skeleton";
import { getApplicationStagePresentation } from "@/components/applications/application-stage";
import { cn } from "cn";
import { UrlPagination } from "@/components/ui/url-pagination";
import { requireAdminPage } from "@/lib/auth-server";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getFilteredApplications } from "@/lib/data/applications";
import { sectionTrail } from "@/lib/utils/breadcrumbs";
import { connection } from "next/server";
import { Suspense } from "react";

type ApplicationsSearchParams = Promise<{ search?: string; page?: string }>;

const BADGE_CLASS = "rounded-full px-2 py-1 text-xs font-medium";

/** Administrators only: every application with its current stage. */
async function ApplicationsContent({
  searchParams,
}: {
  searchParams: ApplicationsSearchParams;
}) {
  const params = await searchParams;
  await connection();
  await requireAdminPage();

  const search = params.search?.trim();
  const page = Math.max(1, Math.floor(Number(params.page)) || 1);

  const data = await getFilteredApplications({
    search,
    page,
    pageSize: DEFAULT_PAGE_SIZE,
  });

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title="Candidature"
        description="Correggi lo stato di una candidatura o eliminala."
        breadcrumbs={sectionTrail(SECTIONS.adminApplications)}
      />
      <AdminSearch placeholder="Cerca per candidato o posizione" />
      <div className="flex flex-col gap-6">
        <AdminListTable
          rows={data.applications}
          hrefFor={(application) => `/admin/applications/${application.id}`}
          labelFor={(application) =>
            `${application.candidate.firstName} ${application.candidate.lastName}`.trim()
          }
          emptyText="Nessuna candidatura trovata"
          columns={[
            {
              header: "Candidato",
              cell: (application) =>
                `${application.candidate.firstName} ${application.candidate.lastName}`.trim(),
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
              cell: (application) => {
                const stage = getApplicationStagePresentation(
                  application.stage,
                );
                return (
                  <span className={cn(BADGE_CLASS, stage.badge)}>
                    {stage.label}
                  </span>
                );
              },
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
          itemLabel="candidatura"
          itemLabelPlural="candidature"
        />
      </div>
    </div>
  );
}

export default function AdminApplicationsPage({
  searchParams,
}: {
  searchParams: ApplicationsSearchParams;
}) {
  return (
    <Suspense
      fallback={
        <AdminListSkeleton
          title="Candidature"
          description="Correggi lo stato di una candidatura o eliminala."
          columns={["Candidato", "Posizione", "Stato"]}
        />
      }
    >
      <ApplicationsContent searchParams={searchParams} />
    </Suspense>
  );
}
