import PageHeader from "@/components/page-header";
import { PendingWork } from "@/components/admin/pending-work";
import { requireAdminPage } from "@/lib/auth-server";
import { getPendingWorkOverview } from "@/lib/data/applications";
import { connection } from "next/server";
import { Suspense } from "react";

/**
 * Home of the Amministratore: the work waiting for anyone across positions.
 * Lists and configuration pages are in the sidebar.
 */
async function AdminHomeContent() {
  await connection();
  await requireAdminPage();
  const pendingWork = await getPendingWorkOverview();

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title="Area admin"
        description="Il lavoro in attesa su tutte le posizioni. Elenchi, configurazione e correzioni sono nel menu."
      />
      <PendingWork rows={pendingWork} />
    </div>
  );
}

export default function AdminHomePage() {
  return (
    <Suspense fallback={null}>
      <AdminHomeContent />
    </Suspense>
  );
}
