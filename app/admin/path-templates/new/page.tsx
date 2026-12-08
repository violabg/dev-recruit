import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { PathTemplateForm } from "@/components/admin/path-template-form";
import { requireAdminPage } from "@/lib/auth-server";
import { sectionTrail } from "@/components/breadcrumbs";
import { connection } from "next/server";
import { Suspense } from "react";

/** Administrators only: a new path template, saved from its name and phases. */
async function NewPathTemplateContent() {
  await connection();
  await requireAdminPage();

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title="Nuovo modello"
        description="Il modello è una copia: modificarlo non tocca le posizioni che lo usano."
        breadcrumbs={sectionTrail(SECTIONS.adminPathTemplates, {
          label: "Nuovo modello",
        })}
      />
      <PathTemplateForm />
    </div>
  );
}

export default function NewPathTemplatePage() {
  return (
    <Suspense fallback={null}>
      <NewPathTemplateContent />
    </Suspense>
  );
}
