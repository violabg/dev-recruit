import { routes } from "@/lib/routes";
import { fullName } from "@/lib/presentation/person";
import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import {
  ApplicationAdminForm,
  ApplicationPhaseAdminForm,
} from "@/components/admin/application-admin-form";
import { CorrectionConfirm } from "@/components/admin/correction-confirm";
import { buttonVariants } from "@/components/ui/button";
import { adminDeleteApplicationAction } from "@/lib/actions/admin/entities";
import {
  adminBackToPhaseAction,
  adminUndoPhaseStopAction,
} from "@/lib/actions/admin/history";
import { requireAdminPage } from "@/lib/auth-server";
import { getApplicationDetail } from "@/lib/data/applications";
import { getActiveReasons } from "@/lib/data/reasons";
import { sectionTrail } from "@/components/breadcrumbs";
import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type ApplicationPageProps = { params: Promise<{ id: string }> };

/**
 * Administrators only: any stage, closed ones included, and the link to the
 * decision when one is recorded.
 */
async function ApplicationContent({ params }: ApplicationPageProps) {
  const { id } = await params;
  await connection();
  await requireAdminPage();

  const [application, reasons] = await Promise.all([
    getApplicationDetail(id),
    getActiveReasons(),
  ]);
  if (!application) {
    notFound();
  }

  const candidateName =
    fullName(application.candidate);

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title={`${candidateName} — ${application.position.title}`}
        breadcrumbs={sectionTrail(SECTIONS.adminApplications, {
          label: `${candidateName} — ${application.position.title}`,
        })}
        actionBtns={
          <>
            {application.decision && (
              <Link
                href={routes.admin.decision(application.id)}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Apri la decisione
              </Link>
            )}
            <CorrectionConfirm
              action={adminDeleteApplicationAction.bind(null, application.id)}
              title="Elimina la candidatura?"
              description="Elimina la candidatura con i suoi esercizi e le sue sessioni."
              label="Elimina candidatura"
              successMessage="Candidatura eliminata"
              variant="destructive"
              destructive
            />
          </>
        }
      />
      <ApplicationAdminForm
        application={{
          id: application.id,
          stage: application.stage,
          triageReasonId: application.triage.reasonId,
          triageNote: application.triage.note,
          practicalInfo: application.practicalInfo,
        }}
        reasons={reasons}
        engagementType={application.position.engagementType}
      />

      <div className="flex flex-col gap-4">
        {application.phases.map((phase) => (
          <ApplicationPhaseAdminForm
            key={phase.applicationPhaseId}
            phase={{
              id: phase.applicationPhaseId,
              name: phase.name,
              status: phase.status,
              outcome: phase.outcome,
              reasonId: phase.reasonId,
              note: phase.note,
            }}
            reasons={reasons}
            guidedActions={
              <>
                {phase.status === "stopped" && (
                  <CorrectionConfirm
                    action={adminUndoPhaseStopAction.bind(
                      null,
                      phase.applicationPhaseId,
                    )}
                    title="Annullare lo stop?"
                    description="La fase torna in attesa dei riscontri o della decisione in base alle sue sessioni, e la candidatura torna in selezione."
                    label="Annulla lo stop"
                    successMessage="Stop annullato"
                  />
                )}
                {phase.status === "advanced" && !application.decision && (
                  <CorrectionConfirm
                    action={adminBackToPhaseAction.bind(
                      null,
                      phase.applicationPhaseId,
                    )}
                    title="Tornare a questa fase?"
                    description="Elimina le fasi successive con le loro sessioni e i riscontri (salvati nello storico) e riapre questa fase."
                    label="Torna a questa fase"
                    successMessage="Candidatura riportata alla fase"
                  />
                )}
              </>
            }
          />
        ))}
      </div>
    </div>
  );
}

export default function AdminApplicationPage(props: ApplicationPageProps) {
  return (
    <Suspense fallback={null}>
      <ApplicationContent {...props} />
    </Suspense>
  );
}
