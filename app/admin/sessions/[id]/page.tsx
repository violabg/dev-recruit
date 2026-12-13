import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { SessionAdminForm } from "@/components/admin/session-admin-form";
import { CorrectionConfirm } from "@/components/admin/correction-confirm";
import { adminDeleteSessionAction } from "@/lib/actions/admin/entities";
import { adminReopenEvaluationAction } from "@/lib/actions/admin/history";
import { requireAdminPage } from "@/lib/auth-server";
import { getAdminSessionDetail } from "@/lib/data/sessions";
import { sectionTrail } from "@/components/breadcrumbs";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type SessionPageProps = { params: Promise<{ id: string }> };

/** Administrators only: edit a session's own fields or delete it. */
async function SessionContent({ params }: SessionPageProps) {
  const { id } = await params;
  await connection();
  await requireAdminPage();

  const session = await getAdminSessionDetail(id);
  if (!session) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title={`${session.candidateName} — Sessione`}
        description={session.positionTitle}
        breadcrumbs={sectionTrail(SECTIONS.adminSessions, {
          label: `${session.candidateName} — Sessione`,
        })}
        actionBtns={
          <>
            {session.evaluationId && (
              <CorrectionConfirm
                action={adminReopenEvaluationAction.bind(null, session.evaluationId)}
                title="Riaprire la valutazione dell'esercizio?"
                description="La valutazione finale dell'esercizio si elimina (resta nella cronologia) e gli intervistatori possono completarla di nuovo. I punti di ciascun intervistatore restano nei suoi riscontri. Se la fase è già stata decisa, annulla prima la decisione della fase."
                label="Riapri valutazione"
                successMessage="Valutazione riaperta"
              />
            )}
            <CorrectionConfirm
              action={adminDeleteSessionAction.bind(null, session.id)}
              title="Elimina la sessione?"
              description="Elimina la sessione con i suoi riscontri."
              label="Elimina sessione"
              successMessage="Sessione eliminata"
              variant="destructive"
              destructive
            />
          </>
        }
      />
      <SessionAdminForm
        session={{
          id: session.id,
          scheduledAt: session.scheduledAt,
          durationMinutes: session.durationMinutes,
          meetingUrl: session.meetingUrl,
          status: session.status,
        }}
      />
    </div>
  );
}

export default function AdminSessionPage(props: SessionPageProps) {
  return (
    <Suspense fallback={null}>
      <SessionContent {...props} />
    </Suspense>
  );
}
