import { routes } from "@/lib/routes";
import { SECTIONS } from "@/components/dashboard/sections";
import { AdminListTable } from "@/components/admin/admin-list-table";
import {
  AdminListFallback,
  AdminListHeader,
  defineAdminList,
} from "@/components/admin/admin-list-page";
import { SESSION_FEEDBACK_STATUS_PRESENTATION } from "@/lib/presentation/session";
import { UrlPagination } from "@/components/ui/url-pagination";
import { requireAdminPage } from "@/lib/auth-server";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getAdminFeedbacks } from "@/lib/data/sessions";
import { connection } from "next/server";
import { Suspense } from "react";
import { parsePageParam } from "@/lib/data/pagination";

type FeedbacksSearchParams = Promise<{ page?: string }>;

const LIST = defineAdminList<Awaited<ReturnType<typeof getAdminFeedbacks>>["feedbacks"][number]>({
  title: "Riscontri",
  description: "Correggi le note di un riscontro o riaprilo.",
  section: SECTIONS.adminFeedbacks,
  columns: [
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
  ],
});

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

  const page = parsePageParam(params.page);
  const data = await getAdminFeedbacks({ page, pageSize: DEFAULT_PAGE_SIZE });

  return (
    <div className="flex flex-col gap-6 w-full">
      <AdminListHeader list={LIST} />
      <div className="flex flex-col gap-6">
        <AdminListTable
          rows={data.feedbacks}
          hrefFor={(feedback) => routes.admin.feedback(feedback.id)}
          labelFor={(feedback) =>
            `${feedback.interviewerName} — ${feedback.candidateName}`
          }
          emptyText="Nessun riscontro"
          columns={LIST.columns}
        />
        <UrlPagination
          pagination={data}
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
    <Suspense fallback={<AdminListFallback list={LIST} />}>
      <FeedbacksContent searchParams={searchParams} />
    </Suspense>
  );
}
