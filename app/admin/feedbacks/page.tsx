import { routes } from "@/lib/routes";
import { SECTIONS } from "@/components/dashboard/sections";
import {
  AdminListPage,
  type AdminListSearchParams,
  defineAdminList,
} from "@/components/admin/admin-list-page";
import { SESSION_FEEDBACK_STATUS_PRESENTATION } from "@/lib/presentation/session";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getAdminFeedbacks } from "@/lib/data/sessions";

const LIST = defineAdminList({
  title: "Riscontri",
  description: "Correggi le note di un riscontro o riaprilo.",
  section: SECTIONS.adminFeedbacks,
  load: async ({ page }) => {
    const { feedbacks: rows, ...pagination } = await getAdminFeedbacks({
      page,
      pageSize: DEFAULT_PAGE_SIZE,
    });
    return { rows, pagination };
  },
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
  hrefFor: (feedback) => routes.admin.feedback(feedback.id),
  labelFor: (feedback) =>
    `${feedback.interviewerName} — ${feedback.candidateName}`,
  emptyText: "Nessun riscontro",
  itemLabels: ["riscontro", "riscontri"],
});

/**
 * Administrators only: every feedback, drafts included. The list is not
 * cached: an unsubmitted feedback is never in a cached read.
 */
export default function AdminFeedbacksPage({
  searchParams,
}: {
  searchParams: AdminListSearchParams;
}) {
  return <AdminListPage list={LIST} searchParams={searchParams} />;
}
