import { fullName } from "@/lib/presentation/person";
import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { CandidateAdminForm } from "@/components/admin/candidate-admin-form";
import { CorrectionConfirm } from "@/components/admin/correction-confirm";
import { adminDeleteCandidateAction } from "@/lib/actions/admin/entities";
import { requireAdminPage } from "@/lib/auth-server";
import { getCandidateWithDetails } from "@/lib/data/candidates";
import { sectionTrail } from "@/components/breadcrumbs";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type CandidatePageProps = { params: Promise<{ id: string }> };

/** Administrators only: edit or delete a candidate; the CV goes with it. */
async function CandidateContent({ params }: CandidatePageProps) {
  const { id } = await params;
  await connection();
  await requireAdminPage();

  const candidate = await getCandidateWithDetails(id);
  if (!candidate) {
    notFound();
  }

  const candidateName = fullName(candidate);

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title={candidateName}
        description={candidate.email}
        breadcrumbs={sectionTrail(SECTIONS.adminCandidates, {
          label: candidateName,
        })}
        actionBtns={
          <CorrectionConfirm
            action={adminDeleteCandidateAction.bind(null, candidate.id)}
            title="Elimina il candidato?"
            description="Elimina il candidato, le sue candidature e il suo CV."
            label="Elimina candidato"
            successMessage="Candidato eliminato"
            variant="destructive"
            destructive
          />
        }
      />
      <CandidateAdminForm
        candidate={{
          id: candidate.id,
          firstName: candidate.firstName,
          lastName: candidate.lastName,
          email: candidate.email,
          doNotContact: candidate.doNotContact,
          doNotContactNote: candidate.doNotContactNote,
        }}
      />
    </div>
  );
}

export default function AdminCandidatePage(props: CandidatePageProps) {
  return (
    <Suspense fallback={null}>
      <CandidateContent {...props} />
    </Suspense>
  );
}
