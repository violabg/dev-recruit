import { routes } from "@/lib/routes";
import { fullName } from "@/lib/presentation/person";
import { SECTIONS } from "@/components/dashboard/sections";
import { AdminListTable } from "@/components/admin/admin-list-table";
import {
  AdminListFallback,
  AdminListHeader,
  defineAdminList,
} from "@/components/admin/admin-list-page";
import { getApplicationStagePresentation } from "@/lib/presentation/application-stage";
import { cn } from "cn";
import { UrlPagination } from "@/components/ui/url-pagination";
import { requireAdminPage } from "@/lib/auth-server";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getFilteredApplications } from "@/lib/data/applications";
import { connection } from "next/server";
import { Suspense } from "react";
import { parsePageParam } from "@/lib/data/pagination";

type ApplicationsSearchParams = Promise<{ search?: string; page?: string }>;

const BADGE_CLASS = "rounded-full px-2 py-1 text-xs font-medium";

const LIST = defineAdminList<Awaited<ReturnType<typeof getFilteredApplications>>["applications"][number]>({
  title: "Candidature",
  description: "Correggi lo stato di una candidatura o eliminala.",
  section: SECTIONS.adminApplications,
  search: "Cerca per candidato o posizione",
  columns: [
    {
      header: "Candidato",
      cell: (application) =>
        fullName(application.candidate),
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
  ],
});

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
  const page = parsePageParam(params.page);

  const data = await getFilteredApplications({
    search,
    page,
    pageSize: DEFAULT_PAGE_SIZE,
  });

  return (
    <div className="flex flex-col gap-6 w-full">
      <AdminListHeader list={LIST} />
      <div className="flex flex-col gap-6">
        <AdminListTable
          rows={data.applications}
          hrefFor={(application) => routes.admin.application(application.id)}
          labelFor={(application) =>
            fullName(application.candidate)
          }
          emptyText="Nessuna candidatura trovata"
          columns={LIST.columns}
        />
        <UrlPagination
          pagination={data}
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
    <Suspense fallback={<AdminListFallback list={LIST} />}>
      <ApplicationsContent searchParams={searchParams} />
    </Suspense>
  );
}
