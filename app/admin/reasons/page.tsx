import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { AdminListTable } from "@/components/admin/admin-list-table";
import { AdminListSkeleton } from "@/components/admin/admin-list-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { requireAdminPage } from "@/lib/auth-server";
import { getReasons } from "@/lib/data/reasons";
import { sectionTrail } from "@/lib/utils/breadcrumbs";
import { Plus } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

/** Administrators only: the flat list of reasons a stop or rejection cites. */
async function ReasonsContent() {
  await connection();
  await requireAdminPage();

  const reasons = await getReasons();

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title="Motivi"
        description="I motivi citati quando una candidatura si ferma."
        breadcrumbs={sectionTrail(SECTIONS.adminReasons)}
        actionBtns={
          <Link
            href={"/admin/reasons/new" as never}
            className={buttonVariants({ variant: "default", size: "sm" })}
          >
            <Plus className="mr-1 size-4" />
            Nuovo motivo
          </Link>
        }
      />
      <AdminListTable
        rows={reasons}
        hrefFor={(reason) => `/admin/reasons/${reason.id}`}
        labelFor={(reason) => reason.label}
        emptyText="Nessun motivo"
        columns={[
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
        ]}
      />
    </div>
  );
}

export default function AdminReasonsPage() {
  return (
    <Suspense
      fallback={
        <AdminListSkeleton
          title="Motivi"
          description="I motivi citati quando una candidatura si ferma."
          columns={["Motivo", "Ordine", "Attivo"]}
        />
      }
    >
      <ReasonsContent />
    </Suspense>
  );
}
