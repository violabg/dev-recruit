import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { ReasonForm } from "@/components/admin/reason-form";
import { requireAdminPage } from "@/lib/auth-server";
import { sectionTrail } from "@/components/breadcrumbs";
import { connection } from "next/server";
import { Suspense } from "react";

/** Administrators only: a new reason of the list. */
async function NewReasonContent() {
  await connection();
  await requireAdminPage();

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title="Nuovo motivo"
        description="Il motivo compare nelle scelte di chi ferma una candidatura."
        breadcrumbs={sectionTrail(SECTIONS.adminReasons, {
          label: "Nuovo motivo",
        })}
      />
      <ReasonForm />
    </div>
  );
}

export default function NewReasonPage() {
  return (
    <Suspense fallback={null}>
      <NewReasonContent />
    </Suspense>
  );
}
