import { routes } from "@/lib/routes";
import { SECTIONS } from "@/components/dashboard/sections";
import {
  AdminListPage,
  defineAdminList,
} from "@/components/admin/admin-list-page";
import { buttonVariants } from "@/components/ui/button";
import { getReasons } from "@/lib/data/reasons";
import { Plus } from "lucide-react";
import Link from "next/link";

const LIST = defineAdminList({
  title: "Motivi",
  description: "I motivi citati quando una candidatura si ferma.",
  section: SECTIONS.adminReasons,
  load: async () => ({ rows: await getReasons() }),
  columns: [
    { header: "Motivo", cell: (reason) => reason.label },
    {
      header: "Ordine",
      cell: (reason) => reason.order,
      alignRight: true,
    },
    {
      header: "Attivo",
      cell: (reason) => (reason.isActive ? "Sì" : "No"),
    },
  ],
  hrefFor: (reason) => routes.admin.reason(reason.id),
  labelFor: (reason) => reason.label,
  emptyText: "Nessun motivo",
});

/** Administrators only: the flat list of reasons a stop or rejection cites. */
export default function AdminReasonsPage() {
  return (
    <AdminListPage
      list={LIST}
      actions={
        <Link
          href={routes.admin.newReason()}
          className={buttonVariants({ variant: "default", size: "sm" })}
        >
          <Plus className="mr-1 size-4" />
          Nuovo motivo
        </Link>
      }
    />
  );
}
