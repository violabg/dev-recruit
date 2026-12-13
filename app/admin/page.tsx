import PageHeader from "@/components/page-header";
import {
  NAV_BY_ACTOR,
  type Section,
  type SectionKey,
} from "@/components/dashboard/sections";
import { PendingWork } from "@/components/admin/pending-work";
import { requireAdminPage } from "@/lib/auth-server";
import { getPendingWorkOverview } from "@/lib/data/applications";
import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";

const ADMIN_TILE_DESCRIPTION: Partial<Record<SectionKey, string>> = {
  users: "Account, ruoli (Responsabile, Intervistatore, Admin) e blocchi",
  adminPositions: "Posizioni, stati e modifica diretta delle fasi",
  adminPathTemplates: "Sequenze di fasi proposte alla creazione di una posizione",
  adminCandidates: "Anagrafiche candidati, CV e flag Non ricontattare",
  adminApplications: "Stadi, triage e riapertura di candidature chiuse",
  adminSessions: "Colloqui pianificati, in corso, conclusi o annullati",
  adminFeedbacks: "Riapri bozze o correggi riscontri già inviati",
  adminDecisions: "Modifica o rettifica decisioni finali registrate",
  adminExercises: "Esercizi tecnici collegati alle fasi o in libreria",
  adminQuestions: "Archivio domande riutilizzabili e preferite",
  adminReasons: "Causali obbligatorie per scarto, stop e rifiuto finale",
  adminHistory: "Correzioni con motivo, prima e dopo; annullamento",
  presets: "Ricette riutilizzabili per generare domande con AI",
  settings: "Linguaggi, framework, livelli di esperienza e contratti",
  mcp: "Accesso e token per l'integrazione MCP",
};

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
        description="Visione globale del lavoro in attesa, configurazione condivisa e correzioni fuori flusso."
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
  const subtitle = ADMIN_TILE_DESCRIPTION[section.key];

  return (
    <li>
      <Link
        href={section.href}
        className="flex items-start gap-3 p-3 border hover:bg-muted/50 rounded-lg transition-colors h-full"
      >
        <span
          aria-hidden
          className={`inline-flex justify-center items-center rounded-md ring-1 size-8 shrink-0 ${section.tile}`}
        >
          <Icon className={`size-4 ${section.text}`} />
        </span>
        <span className="flex flex-col gap-0.5 min-w-0">
          <span className="font-medium text-sm">{section.label}</span>
          {subtitle && (
            <span className="text-muted-foreground text-xs leading-snug">
              {subtitle}
            </span>
          )}
        </span>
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
