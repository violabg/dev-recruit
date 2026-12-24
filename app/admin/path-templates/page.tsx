import { routes } from "@/lib/routes";
import { SECTIONS } from "@/components/dashboard/sections";
import {
  AdminListPage,
  defineAdminList,
} from "@/components/admin/admin-list-page";
import { buttonVariants } from "@/components/ui/button";
import { getPathTemplates } from "@/lib/data/path-templates";
import { Plus } from "lucide-react";
import Link from "next/link";

const LIST = defineAdminList({
  title: "Modelli di percorso",
  description: "I modelli da copiare in una posizione quando la crei.",
  section: SECTIONS.adminPathTemplates,
  load: async () => ({ rows: await getPathTemplates() }),
  columns: [
    { header: "Nome", cell: (template) => template.name },
    {
      header: "Fasi",
      cell: (template) =>
        template.phases.map((phase) => phase.name).join(" → "),
    },
  ],
  hrefFor: (template) => routes.admin.pathTemplate(template.id),
  labelFor: (template) => template.name,
  emptyText: "Nessun modello di percorso",
});

/** Administrators only: every path template with its ordered phases. */
export default function AdminPathTemplatesPage() {
  return (
    <AdminListPage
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
  );
}
