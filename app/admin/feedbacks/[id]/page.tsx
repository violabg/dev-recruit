import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { FeedbackAdminForm } from "@/components/admin/feedback-admin-form";
import { DeleteWithConfirm } from "@/components/ui/delete-with-confirm";
import { adminDeleteFeedbackAction } from "@/lib/actions/admin/entities";
import { requireAdminPage } from "@/lib/auth-server";
import { getAdminFeedbackDetail } from "@/lib/data/sessions";
import { sectionTrail } from "@/components/breadcrumbs";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type FeedbackPageProps = { params: Promise<{ id: string }> };

/**
 * Administrators only: notes and reopen of one feedback. The recommendation
 * and the scores are never shown here. The read is uncached: the feedback may
 * be a draft.
 */
async function FeedbackContent({ params }: FeedbackPageProps) {
  const { id } = await params;
  await connection();
  await requireAdminPage();

  const feedback = await getAdminFeedbackDetail(id);
  if (!feedback) {
    notFound();
  }

  const title = `${feedback.interviewerName} — ${feedback.candidateName}`;

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title={title}
        description={feedback.positionTitle}
        breadcrumbs={sectionTrail(SECTIONS.adminFeedbacks, { label: title })}
        actionBtns={
          <DeleteWithConfirm
            deleteAction={adminDeleteFeedbackAction.bind(null, feedback.id)}
            title="Elimina i riscontri?"
            description="Elimina i riscontri di questa sessione."
            label="Elimina riscontri"
            successMessage="Riscontri eliminati"
            variant="outline"
          />
        }
      />
      <FeedbackAdminForm
        feedback={{
          id: feedback.id,
          notes: feedback.notes,
          exerciseOutcome: feedback.exerciseOutcome,
          status: feedback.status,
        }}
      />
    </div>
  );
}

export default function AdminFeedbackPage(props: FeedbackPageProps) {
  return (
    <Suspense fallback={null}>
      <FeedbackContent {...props} />
    </Suspense>
  );
}
