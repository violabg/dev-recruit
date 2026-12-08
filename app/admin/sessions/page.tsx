import { routes } from "@/lib/routes";
import { formatDateTime } from "@/lib/utils/dates";
import { SECTIONS } from "@/components/dashboard/sections";
import { AdminListTable } from "@/components/admin/admin-list-table";
import {
  AdminListFallback,
  AdminListHeader,
  defineAdminList,
} from "@/components/admin/admin-list-page";
import { SESSION_STATUS_PRESENTATION } from "@/lib/presentation/session";
import { cn } from "cn";
import { UrlPagination } from "@/components/ui/url-pagination";
import { requireAdminPage } from "@/lib/auth-server";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getAdminSessions } from "@/lib/data/sessions";
import { connection } from "next/server";
import { Suspense } from "react";
import { parsePageParam } from "@/lib/data/pagination";

type SessionsSearchParams = Promise<{ search?: string; page?: string }>;

const BADGE_CLASS = "rounded-full px-2 py-1 text-xs font-medium";

const LIST = defineAdminList<Awaited<ReturnType<typeof getAdminSessions>>["sessions"][number]>({
  title: "Sessioni",
  description: "Correggi data, durata, link e stato di una sessione.",
  section: SECTIONS.adminSessions,
  search: "Cerca per candidato o posizione",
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
      cell: (session) =>
        formatDateTime(session.scheduledAt),
    },
    {
      header: "Stato",
      cell: (session) => {
        const status = SESSION_STATUS_PRESENTATION[session.status];
        return (
          <span className={cn(BADGE_CLASS, status.badge)}>
            {status.label}
          </span>
        );
      },
    },
    {
      header: "Intervistatori",
      cell: (session) => session.interviewerNames.join(", "),
    },
  ],
});

/** Administrators only: every session (today's sessions) with its panel. */
async function SessionsContent({
  searchParams,
}: {
  searchParams: SessionsSearchParams;
}) {
  const params = await searchParams;
  await connection();
  await requireAdminPage();

  const search = params.search?.trim();
  const page = parsePageParam(params.page);

  const data = await getAdminSessions({
    search,
    page,
    pageSize: DEFAULT_PAGE_SIZE,
  });

  return (
    <div className="flex flex-col gap-6 w-full">
      <AdminListHeader list={LIST} />
      <div className="flex flex-col gap-6">
        <AdminListTable
          rows={data.sessions}
          hrefFor={(session) => routes.admin.session(session.id)}
          labelFor={(session) => session.candidateName}
          emptyText="Nessuna sessione trovata"
          columns={LIST.columns}
        />
        <UrlPagination
          pagination={data}
          itemLabel="sessione"
          itemLabelPlural="sessioni"
        />
      </div>
    </div>
  );
}

export default function AdminSessionsPage({
  searchParams,
}: {
  searchParams: SessionsSearchParams;
}) {
  return (
    <Suspense fallback={<AdminListFallback list={LIST} />}>
      <SessionsContent searchParams={searchParams} />
    </Suspense>
  );
}
