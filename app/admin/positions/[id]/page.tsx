import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { PositionAdminForm } from "@/components/admin/position-admin-form";
import { PositionPhaseAdminList } from "@/components/admin/position-phase-admin-list";
import { CorrectionConfirm } from "@/components/admin/correction-confirm";
import { PositionTransferHistory } from "@/components/positions/position-transfer-history";
import { adminDeletePositionAction } from "@/lib/actions/admin/entities";
import { requireAdminPage } from "@/lib/auth-server";
import { getPositionTransfers } from "@/lib/data/history";
import { getPositionPhases } from "@/lib/data/position-phases";
import { getPathTemplates } from "@/lib/data/path-templates";
import { getPositionById } from "@/lib/data/positions";
import { getPositionOwnerOptions } from "@/lib/data/users";
import { sectionTrail } from "@/components/breadcrumbs";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type PositionPageProps = { params: Promise<{ id: string }> };

/**
 * Administrators only: the flow's state rules do not apply here, so any
 * field of a position in any state can be corrected, and deleting it removes
 * its applications, exercises and sessions with it.
 */
async function PositionAdminContent({ params }: PositionPageProps) {
  const { id } = await params;
  await connection();
  await requireAdminPage();

  const [position, phases, users, templates, transfers] = await Promise.all([
    getPositionById(id),
    getPositionPhases(id),
    getPositionOwnerOptions(),
    getPathTemplates(),
    getPositionTransfers(id),
  ]);

  if (!position) {
    notFound();
  }

  const pathTemplateName = position.pathTemplateId
    ? (templates.find((template) => template.id === position.pathTemplateId)
        ?.name ?? null)
    : null;

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title={position.title}
        breadcrumbs={sectionTrail(SECTIONS.adminPositions, {
          label: position.title,
        })}
        actionBtns={
          <CorrectionConfirm
            action={adminDeletePositionAction.bind(null, position.id)}
            title="Elimina la posizione?"
            description="Elimina la posizione con le sue fasi, le preparazioni, gli esercizi, le candidature e le sessioni."
            label="Elimina posizione"
            successMessage="Posizione eliminata"
            variant="destructive"
            destructive
          />
        }
      />
      <PositionAdminForm
        position={{
          id: position.id,
          title: position.title,
          description: position.description,
          status: position.status,
          engagementType: position.engagementType,
          ownerId: position.ownerId,
          experienceLevel: position.experienceLevel,
          skills: position.skills,
          softSkills: position.softSkills,
          contractType: position.contractType,
          pathTemplateName,
        }}
        users={users.map((user) => ({ id: user.id, name: user.name }))}
      />
      <PositionPhaseAdminList phases={phases} />
      <PositionTransferHistory transfers={transfers} />
    </div>
  );
}

export default function AdminPositionPage(props: PositionPageProps) {
  return (
    <Suspense fallback={null}>
      <PositionAdminContent {...props} />
    </Suspense>
  );
}
