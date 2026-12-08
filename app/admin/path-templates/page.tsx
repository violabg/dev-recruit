import { routes } from "@/lib/routes";
import { SECTIONS } from "@/components/dashboard/sections";
import { AdminListTable } from "@/components/admin/admin-list-table";
import {
  AdminListFallback,
  AdminListHeader,
  defineAdminList,
} from "@/components/admin/admin-list-page";
import { buttonVariants } from "@/components/ui/button";
import { requireAdminPage } from "@/lib/auth-server";
import { getPathTemplates } from "@/lib/data/path-templates";
import { Plus } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

const LIST = defineAdminList<Awaited<ReturnType<typeof getPathTemplates>>[number]>({
  title: "Modelli di percorso",
  description: "I modelli da copiare in una posizione quando la crei.",
  section: SECTIONS.adminPathTemplates,
  columns: [
    { header: "Nome", cell: (template) => template.name },
    {
      header: "Fasi",
      cell: (template) =>
        template.phases.map((phase) => phase.name).join(" → "),
    },
  ],
});

/** Administrators only: every path template with its ordered phases. */
async function PathTemplatesContent() {
  await connection();
  await requireAdminPage();

  const templates = await getPathTemplates();

  return (
    <div className="flex flex-col gap-6 w-full">
      <AdminListHeader
        list={LIST}
        actions={
          <Link
            href={routes.admin.newPathTemplate()}
            className={buttonVariants({ variant: "default", size: "sm" })}
          >
            <Plus className="mr-1 size-4" />
            Nuovo modello
          </Link>
        }
      />
      <AdminListTable
        rows={templates}
        hrefFor={(template) => routes.admin.pathTemplate(template.id)}
        labelFor={(template) => template.name}
        emptyText="Nessun modello di percorso"
        columns={LIST.columns}
      />
    </div>
  );
}

export default function AdminPathTemplatesPage() {
  return (
    <Suspense fallback={<AdminListFallback list={LIST} />}>
      <PathTemplatesContent />
    </Suspense>
  );
}
