import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { DecisionAdminForm } from "@/components/admin/decision-admin-form";
import { DeleteWithConfirm } from "@/components/ui/delete-with-confirm";
import { adminUpdateDecisionAction } from "@/lib/actions/admin/entities";
import { requireAdminPage } from "@/lib/auth-server";
import { getAdminDecisionDetail } from "@/lib/data/applications";
import { getPositionFieldOptions } from "@/lib/data/reference-data";
import { getActiveReasons } from "@/lib/data/reasons";
import { sectionTrail } from "@/components/breadcrumbs";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type DecisionPageProps = { params: Promise<{ id: string }> };

/**
 * Administrators only: change the outcome or cancel the decision. Cancelling
 * clears decision, rationale, author and date: the application is open again.
 */
async function DecisionContent({ params }: DecisionPageProps) {
  const { id } = await params;
  await connection();
  await requireAdminPage();

  const [decision, reasons, fieldOptions] = await Promise.all([
    getAdminDecisionDetail(id),
    getActiveReasons(),
    getPositionFieldOptions(),
  ]);
  if (!decision) {
    notFound();
  }

  const title = `${decision.candidateName} — ${decision.positionTitle}`;

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title={title}
        breadcrumbs={sectionTrail(SECTIONS.adminDecisions, { label: title })}
        actionBtns={
          <DeleteWithConfirm
            deleteAction={adminUpdateDecisionAction.bind(null, decision.id, {
              decision: null,
              decisionReasonId: null,
              decisionNote: null,
              decisionSalary: null,
              decisionContractType: null,
              decisionDailyRate: null,
              decisionDurationMonths: null,
            })}
            title="Annulla la decisione?"
            description="L'esito registrato viene cancellato e la candidatura torna aperta."
            label="Annulla decisione"
            successMessage="Decisione annullata"
            variant="outline"
          />
        }
      />
      <DecisionAdminForm
        decision={{
          id: decision.id,
          decision: decision.decision as never,
          decisionReasonId: decision.decisionReasonId,
          decisionNote: decision.decisionNote,
          decisionSalary: decision.decisionSalary,
          decisionContractType: decision.decisionContractType,
          decisionDailyRate: decision.decisionDailyRate,
          decisionDurationMonths: decision.decisionDurationMonths,
        }}
        reasons={reasons}
        contractTypes={fieldOptions.contractTypes}
      />
    </div>
  );
}

export default function AdminDecisionPage(props: DecisionPageProps) {
  return (
    <Suspense fallback={null}>
      <DecisionContent {...props} />
    </Suspense>
  );
}
