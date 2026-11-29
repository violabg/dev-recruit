import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { AdminSearch } from "@/components/admin/admin-search";
import { AdminListTable } from "@/components/admin/admin-list-table";
import { AdminListSkeleton } from "@/components/admin/admin-list-skeleton";
import { DECISION_OUTCOME_LABEL } from "@/components/applications/decision/decision-presentation";
import { UrlPagination } from "@/components/ui/url-pagination";
import { requireAdminPage } from "@/lib/auth-server";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getDecidedApplications } from "@/lib/data/applications";
import { sectionTrail } from "@/lib/utils/breadcrumbs";
import { connection } from "next/server";
import { Suspense } from "react";

type DecisionsSearchParams = Promise<{ search?: string; page?: string }>;

function decisionLabel(value: string): string {
  return (
    DECISION_OUTCOME_LABEL[value as keyof typeof DECISION_OUTCOME_LABEL] ??
    value
  );
}

/** Administrators only: every application with a recorded decision. */
async function DecisionsContent({
  searchParams,
}: {
  searchParams: DecisionsSearchParams;
}) {
  const params = await searchParams;
  await connection();
  await requireAdminPage();

  const search = params.search?.trim();
  const page = Math.max(1, Math.floor(Number(params.page)) || 1);

  const data = await getDecidedApplications({
    search,
    page,
    pageSize: DEFAULT_PAGE_SIZE,
  });

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title="Decisioni"
        description="Correggi o annulla un esito registrato."
        breadcrumbs={sectionTrail(SECTIONS.adminDecisions)}
      />
      <AdminSearch placeholder="Cerca per candidato o posizione" />
      <div className="flex flex-col gap-6">
        <AdminListTable
          rows={data.applications}
          hrefFor={(application) => `/admin/decisions/${application.id}`}
          labelFor={(application) => application.candidateName}
          emptyText="Nessuna decisione registrata"
          columns={[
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
                application.decidedAt
                  ? new Date(application.decidedAt).toLocaleDateString("it-IT")
                  : "—",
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
          itemLabel="decisione"
          itemLabelPlural="decisioni"
        />
      </div>
    </div>
  );
}

export default function AdminDecisionsPage({
  searchParams,
}: {
  searchParams: DecisionsSearchParams;
}) {
  return (
    <Suspense
      fallback={
        <AdminListSkeleton
          title="Decisioni"
          description="Correggi o annulla un esito registrato."
          columns={[
            "Candidato",
            "Posizione",
            "Esito",
            "Deciso da",
            "Data",
          ]}
        />
      }
    >
      <DecisionsContent searchParams={searchParams} />
    </Suspense>
  );
}
