import { routes } from "@/lib/routes";
import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { sectionTrail } from "@/components/breadcrumbs";
import { CorrectionConfirm } from "@/components/admin/correction-confirm";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { undoCorrectionAction } from "@/lib/actions/admin/history";
import { requireAdminPage } from "@/lib/auth-server";
import { getCorrections, type CorrectionRow } from "@/lib/data/history";
import {
  CORRECTION_ACTION_LABEL,
  CORRECTION_ENTITY_LABEL,
  changeLines,
  isUndoable,
} from "@/lib/presentation/history";
import { formatDateTime } from "@/lib/utils/dates";
import { Undo2 } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

/**
 * Administrators only: every admin correction, newest first, with its reason
 * and the values before and after; an entry can be undone while the data
 * still holds the values it left.
 */
async function HistoryContent() {
  await connection();
  await requireAdminPage();
  const entries = await getCorrections();

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title="Storico correzioni"
        description="Ogni correzione dell'amministratore, con motivo, autore, data e valori prima e dopo."
        breadcrumbs={sectionTrail(SECTIONS.adminHistory)}
      />
      {entries.length === 0 ? (
        <p className="text-muted-foreground text-sm">Nessuna correzione.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {entries.map((entry) => (
            <li key={entry.id}>
              <CorrectionCard entry={entry} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CorrectionCard({ entry }: { entry: CorrectionRow }) {
  const lines = changeLines(entry.before, entry.after);
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">
            {CORRECTION_ACTION_LABEL[entry.action] ?? entry.action}
          </span>
          <span className="text-muted-foreground">
            {CORRECTION_ENTITY_LABEL[entry.entity] ?? entry.entity}
          </span>
          {entry.applicationId && (
            <Link
              href={routes.admin.application(entry.applicationId)}
              className="text-primary text-sm underline-offset-4 hover:underline"
            >
              Apri la candidatura
            </Link>
          )}
          {entry.undoneById && <Badge variant="secondary">Annullata</Badge>}
          <span className="ml-auto text-muted-foreground text-xs">
            {entry.authorName} · {formatDateTime(entry.createdAt)}
          </span>
        </div>
        <p className="text-sm">
          <span className="text-muted-foreground">Motivo: </span>
          {entry.reason}
        </p>
        {lines.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">
              Prima e dopo ({lines.length})
            </summary>
            <ul className="mt-2 flex flex-col gap-1">
              {lines.map((line) => (
                <li key={`${line.table}-${line.id}`}>
                  <span className="font-medium">
                    {CORRECTION_ENTITY_LABEL[line.table] ?? line.table}
                  </span>{" "}
                  {line.kind === "created" && "creata dalla correzione"}
                  {line.kind === "deleted" && "eliminata dalla correzione"}
                  {line.columns.map((column) => (
                    <span key={column.column} className="block pl-4 text-muted-foreground">
                      {column.column}: {column.before} → {column.after}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          </details>
        )}
        {!entry.undoneById && isUndoable(entry) && (
          <div className="flex justify-end">
            <CorrectionConfirm
              action={undoCorrectionAction.bind(null, entry.id)}
              title="Annullare la correzione?"
              description="I dati tornano ai valori di prima. Se nel frattempo sono cambiati, l'annullamento viene rifiutato."
              label="Annulla"
              icon={<Undo2 className="mr-1 size-4" />}
              successMessage="Correzione annullata"
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function AdminHistoryPage() {
  return (
    <Suspense fallback={null}>
      <HistoryContent />
    </Suspense>
  );
}
