import { routes } from "@/lib/routes";
import { formatDate } from "@/lib/utils/dates";
import { SECTIONS } from "@/components/dashboard/sections";
import { AdminListTable } from "@/components/admin/admin-list-table";
import {
  AdminListFallback,
  AdminListHeader,
  defineAdminList,
} from "@/components/admin/admin-list-page";
import { DECISION_OUTCOME_LABEL } from "@/lib/presentation/decision";
import { UrlPagination } from "@/components/ui/url-pagination";
import { requireAdminPage } from "@/lib/auth-server";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getDecidedApplications } from "@/lib/data/applications";
import { connection } from "next/server";
import { Suspense } from "react";
import { parsePageParam } from "@/lib/data/pagination";

type DecisionsSearchParams = Promise<{ search?: string; page?: string }>;

function decisionLabel(value: string): string {
  return (
    DECISION_OUTCOME_LABEL[value as keyof typeof DECISION_OUTCOME_LABEL] ??
    value
  );
}

const LIST = defineAdminList<Awaited<ReturnType<typeof getDecidedApplications>>["applications"][number]>({
  title: "Decisioni",
  description: "Correggi o annulla un esito registrato.",
  section: SECTIONS.adminDecisions,
  search: "Cerca per candidato o posizione",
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
        application.decidedAt
          ? formatDate(application.decidedAt)
          : "—",
    },
  ],
});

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
  const page = parsePageParam(params.page);

  const data = await getDecidedApplications({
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
          hrefFor={(application) => routes.admin.decision(application.id)}
          labelFor={(application) => application.candidateName}
          emptyText="Nessuna decisione registrata"
          columns={LIST.columns}
        />
        <UrlPagination
          pagination={data}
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
    <Suspense fallback={<AdminListFallback list={LIST} />}>
      <DecisionsContent searchParams={searchParams} />
    </Suspense>
  );
}
