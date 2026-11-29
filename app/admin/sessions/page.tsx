import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { AdminSearch } from "@/components/admin/admin-search";
import { AdminListTable } from "@/components/admin/admin-list-table";
import { AdminListSkeleton } from "@/components/admin/admin-list-skeleton";
import { SESSION_STATUS_PRESENTATION } from "@/components/sessions/session-presentation";
import { cn } from "cn";
import { UrlPagination } from "@/components/ui/url-pagination";
import { requireAdminPage } from "@/lib/auth-server";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getAdminSessions } from "@/lib/data/sessions";
import { sectionTrail } from "@/lib/utils/breadcrumbs";
import { connection } from "next/server";
import { Suspense } from "react";

type SessionsSearchParams = Promise<{ search?: string; page?: string }>;

const BADGE_CLASS = "rounded-full px-2 py-1 text-xs font-medium";

/** Administrators only: every session (today's interviews) with its panel. */
async function SessionsContent({
  searchParams,
}: {
  searchParams: SessionsSearchParams;
}) {
  const params = await searchParams;
  await connection();
  await requireAdminPage();

  const search = params.search?.trim();
  const page = Math.max(1, Math.floor(Number(params.page)) || 1);

  const data = await getAdminSessions({
    search,
    page,
    pageSize: DEFAULT_PAGE_SIZE,
  });

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title="Sessioni"
        description="Correggi data, durata, link e stato di una sessione."
        breadcrumbs={sectionTrail(SECTIONS.adminSessions)}
      />
      <AdminSearch placeholder="Cerca per candidato o posizione" />
      <div className="flex flex-col gap-6">
        <AdminListTable
          rows={data.sessions}
          hrefFor={(session) => `/admin/sessions/${session.id}`}
          labelFor={(session) => session.candidateName}
          emptyText="Nessuna sessione trovata"
          columns={[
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
                new Date(session.scheduledAt).toLocaleString("it-IT", {
                  dateStyle: "short",
                  timeStyle: "short",
                }),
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
    <Suspense
      fallback={
        <AdminListSkeleton
          title="Sessioni"
          description="Correggi data, durata, link e stato di una sessione."
          columns={[
            "Candidato",
            "Posizione",
            "Data",
            "Stato",
            "Intervistatori",
          ]}
        />
      }
    >
      <SessionsContent searchParams={searchParams} />
    </Suspense>
  );
}
