import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { DecisionAdminForm } from "@/components/admin/decision-admin-form";
import { CorrectionConfirm } from "@/components/admin/correction-confirm";
import { adminUndoFinalDecisionAction } from "@/lib/actions/admin/history";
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
          <CorrectionConfirm
            action={adminUndoFinalDecisionAction.bind(null, decision.id)}
            title="Annulla la decisione?"
            description="L'esito, il motivo, le condizioni, l'autore e la data vengono cancellati: la candidatura torna in attesa della decisione finale. Le fasi restano come sono."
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
