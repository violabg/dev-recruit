import PageHeader from "@/components/page-header";
import { NAV_BY_ACTOR, type Section } from "@/components/dashboard/sections";
import { PendingWork } from "@/components/admin/pending-work";
import { requireAdminPage } from "@/lib/auth-server";
import { getPendingWorkOverview } from "@/lib/data/applications";
import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";

/**
 * Home of the Amministratore: the work waiting for anyone across positions,
 * then one link per list and per shared configuration page, grouped as in
 * the sidebar.
 */
async function AdminHomeContent() {
  await connection();
  await requireAdminPage();
  const pendingWork = await getPendingWorkOverview();

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title="Area admin"
        description="Correggi i dati e gestisci la configurazione condivisa."
      />
      <PendingWork rows={pendingWork} />
      <div className="flex flex-col gap-8">
        {NAV_BY_ACTOR.admin.map((group, index) => (
          <section key={group.label ?? index} className="flex flex-col gap-3">
            <h2 className="font-semibold text-heading text-sm">
              {group.label}
            </h2>
            <ul className="gap-2 grid grid-cols-1 @3xl/page:grid-cols-2 @5xl/page:grid-cols-3">
              {group.items.map((section) => (
                <AdminHomeLink key={section.key} section={section} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function AdminHomeLink({ section }: { section: Section }) {
  const Icon = section.icon;

  return (
    <li>
      <Link
        href={section.href}
        className="flex items-center gap-3 p-3 border hover:bg-muted/50 rounded-lg transition-colors"
      >
        <span
          aria-hidden
          className={`inline-flex justify-center items-center rounded-md ring-1 size-8 ${section.tile}`}
        >
          <Icon className={`size-4 ${section.text}`} />
        </span>
        <span className="font-medium text-sm">{section.label}</span>
      </Link>
    </li>
  );
}

export default function AdminHomePage() {
  return (
    <Suspense fallback={null}>
      <AdminHomeContent />
    </Suspense>
  );
}
