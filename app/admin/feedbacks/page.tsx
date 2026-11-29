import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { AdminListTable } from "@/components/admin/admin-list-table";
import { AdminListSkeleton } from "@/components/admin/admin-list-skeleton";
import { SESSION_FEEDBACK_STATUS_PRESENTATION } from "@/components/sessions/session-presentation";
import { UrlPagination } from "@/components/ui/url-pagination";
import { requireAdminPage } from "@/lib/auth-server";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getAdminFeedbacks } from "@/lib/data/sessions";
import { sectionTrail } from "@/lib/utils/breadcrumbs";
import { connection } from "next/server";
import { Suspense } from "react";

type FeedbacksSearchParams = Promise<{ page?: string }>;

/**
 * Administrators only: every feedback, drafts included. The list is not
 * cached: an unsubmitted feedback is never in a cached read.
 */
async function FeedbacksContent({
  searchParams,
}: {
  searchParams: FeedbacksSearchParams;
}) {
  const params = await searchParams;
  await connection();
  await requireAdminPage();

  const page = Math.max(1, Math.floor(Number(params.page)) || 1);
  const data = await getAdminFeedbacks({ page, pageSize: DEFAULT_PAGE_SIZE });

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title="Riscontri"
        description="Correggi le note di un riscontro o riaprilo."
        breadcrumbs={sectionTrail(SECTIONS.adminFeedbacks)}
      />
      <div className="flex flex-col gap-6">
        <AdminListTable
          rows={data.feedbacks}
          hrefFor={(feedback) => `/admin/feedbacks/${feedback.id}`}
          labelFor={(feedback) =>
            `${feedback.interviewerName} — ${feedback.candidateName}`
          }
          emptyText="Nessun riscontro"
          columns={[
            {
              header: "Intervistatore",
              cell: (feedback) => feedback.interviewerName,
            },
            {
              header: "Candidato",
              cell: (feedback) => feedback.candidateName,
            },
            {
              header: "Posizione",
              cell: (feedback) => feedback.positionTitle,
            },
            {
              header: "Stato",
              cell: (feedback) =>
                SESSION_FEEDBACK_STATUS_PRESENTATION[feedback.status].label,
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
          itemLabel="riscontro"
          itemLabelPlural="riscontri"
        />
      </div>
    </div>
  );
}

export default function AdminFeedbacksPage({
  searchParams,
}: {
  searchParams: FeedbacksSearchParams;
}) {
  return (
    <Suspense
      fallback={
        <AdminListSkeleton
          title="Riscontri"
          description="Correggi le note di un riscontro o riaprilo."
          columns={["Intervistatore", "Candidato", "Posizione", "Stato"]}
        />
      }
    >
      <FeedbacksContent searchParams={searchParams} />
    </Suspense>
  );
}
