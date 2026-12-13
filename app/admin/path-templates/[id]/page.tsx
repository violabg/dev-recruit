import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { PathTemplateForm } from "@/components/admin/path-template-form";
import { DeleteWithConfirm } from "@/components/ui/delete-with-confirm";
import { routes } from "@/lib/routes";
import { deletePathTemplateAction } from "@/lib/actions/admin/path-templates";
import { requireAdminPage } from "@/lib/auth-server";
import { getPathTemplateById } from "@/lib/data/path-templates";
import { sectionTrail } from "@/components/breadcrumbs";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type PathTemplatePageProps = { params: Promise<{ id: string }> };

/** Administrators only: edit or delete a path template; positions are safe. */
async function PathTemplateContent({ params }: PathTemplatePageProps) {
  const { id } = await params;
  await connection();
  await requireAdminPage();

  const template = await getPathTemplateById(id);
  if (!template) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title={template.name}
        breadcrumbs={sectionTrail(SECTIONS.adminPathTemplates, {
          label: template.name,
        })}
        actionBtns={
          <DeleteWithConfirm
            deleteAction={deletePathTemplateAction.bind(null, template.id)}
            redirectTo={routes.admin.pathTemplates()}
            title="Elimina il modello?"
            description="Le posizioni che lo hanno copiato non cambiano."
            label="Elimina modello"
            successMessage="Modello eliminato"
            variant="outline"
          />
        }
      />
      <PathTemplateForm
        template={{
          id: template.id,
          name: template.name,
          description: template.description,
          phases: template.phases.map((phase) => ({
            name: phase.name,
            type: phase.type,
          })),
        }}
      />
    </div>
  );
}

export default function AdminPathTemplatePage(props: PathTemplatePageProps) {
  return (
    <Suspense fallback={null}>
      <PathTemplateContent {...props} />
    </Suspense>
  );
}
