import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { ReasonForm } from "@/components/admin/reason-form";
import { DeleteWithConfirm } from "@/components/ui/delete-with-confirm";
import { deleteReasonAction } from "@/lib/actions/admin/reasons";
import { requireAdminPage } from "@/lib/auth-server";
import { getReasonById } from "@/lib/data/reasons";
import { sectionTrail } from "@/components/breadcrumbs";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type ReasonPageProps = { params: Promise<{ id: string }> };

/** Administrators only: edit or delete one reason of the list. */
async function ReasonContent({ params }: ReasonPageProps) {
  const { id } = await params;
  await connection();
  await requireAdminPage();

  const reason = await getReasonById(id);
  if (!reason) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title={reason.label}
        breadcrumbs={sectionTrail(SECTIONS.adminReasons, {
          label: reason.label,
        })}
        actionBtns={
          <DeleteWithConfirm
            deleteAction={deleteReasonAction.bind(null, reason.id)}
            title="Elimina il motivo?"
            description="Il motivo non sarà più offerto."
            label="Elimina motivo"
            successMessage="Motivo eliminato"
            variant="outline"
          />
        }
      />
      <ReasonForm reason={reason} />
    </div>
  );
}

export default function AdminReasonPage(props: ReasonPageProps) {
  return (
    <Suspense fallback={null}>
      <ReasonContent {...props} />
    </Suspense>
  );
}
