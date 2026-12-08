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
import { getReasons } from "@/lib/data/reasons";
import { Plus } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

const LIST = defineAdminList<Awaited<ReturnType<typeof getReasons>>[number]>({
  title: "Motivi",
  description: "I motivi citati quando una candidatura si ferma.",
  section: SECTIONS.adminReasons,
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
});

/** Administrators only: the flat list of reasons a stop or rejection cites. */
async function ReasonsContent() {
  await connection();
  await requireAdminPage();

  const reasons = await getReasons();

  return (
    <div className="flex flex-col gap-6 w-full">
      <AdminListHeader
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
      <AdminListTable
        rows={reasons}
        hrefFor={(reason) => routes.admin.reason(reason.id)}
        labelFor={(reason) => reason.label}
        emptyText="Nessun motivo"
        columns={LIST.columns}
      />
    </div>
  );
}

export default function AdminReasonsPage() {
  return (
    <Suspense fallback={<AdminListFallback list={LIST} />}>
      <ReasonsContent />
    </Suspense>
  );
}
