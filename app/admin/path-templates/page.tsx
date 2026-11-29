import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { AdminListTable } from "@/components/admin/admin-list-table";
import { AdminListSkeleton } from "@/components/admin/admin-list-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { requireAdminPage } from "@/lib/auth-server";
import { getPathTemplates } from "@/lib/data/path-templates";
import { sectionTrail } from "@/lib/utils/breadcrumbs";
import { Plus } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

/** Administrators only: every path template with its ordered phases. */
async function PathTemplatesContent() {
  await connection();
  await requireAdminPage();

  const templates = await getPathTemplates();

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title="Modelli di percorso"
        description="I modelli da copiare in una posizione quando la crei."
        breadcrumbs={sectionTrail(SECTIONS.adminPathTemplates)}
        actionBtns={
          <Link
            href={"/admin/path-templates/new" as never}
            className={buttonVariants({ variant: "default", size: "sm" })}
          >
            <Plus className="mr-1 size-4" />
            Nuovo modello
          </Link>
        }
      />
      <AdminListTable
        rows={templates}
        hrefFor={(template) => `/admin/path-templates/${template.id}`}
        labelFor={(template) => template.name}
        emptyText="Nessun modello di percorso"
        columns={[
          { header: "Nome", cell: (template) => template.name },
          {
            header: "Fasi",
            cell: (template) =>
              template.phases.map((phase) => phase.name).join(" → "),
          },
        ]}
      />
    </div>
  );
}

export default function AdminPathTemplatesPage() {
  return (
    <Suspense
      fallback={
        <AdminListSkeleton
          title="Modelli di percorso"
          description="I modelli da copiare in una posizione quando la crei."
          columns={["Nome", "Fasi"]}
        />
      }
    >
      <PathTemplatesContent />
    </Suspense>
  );
}
