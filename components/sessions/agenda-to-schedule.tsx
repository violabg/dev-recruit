import { QueueList, QueueRow } from "@/components/flow";
import type { ActionCenterData } from "@/lib/data/applications";
import { routes } from "@/lib/routes";

/**
 * The viewer's phases still without a session, above the agenda: scheduling
 * starts here, from the application of each row.
 */
export function AgendaToSchedule({
  rows,
}: {
  rows: ActionCenterData["withoutSession"];
}) {
  if (rows.length === 0) return null;

  return (
    <section className="flex flex-col gap-3" aria-labelledby="da-pianificare">
      <div className="flex flex-col gap-1">
        <h2 id="da-pianificare" className="font-semibold">
          Da pianificare ({rows.length})
        </h2>
        <p className="text-muted-foreground text-sm">
          Candidature delle tue posizioni ferme a una fase senza sessione.
        </p>
      </div>
      <QueueList>
        {rows.map((row, index) => (
          <QueueRow
            key={row.applicationPhaseId}
            href={routes.newSession(row.applicationId, row.applicationPhaseId)}
            title={row.candidateName}
            context={row.positionTitle}
            detail={row.phaseName}
            verb="Pianifica"
            primary={index === 0}
          />
        ))}
      </QueueList>
    </section>
  );
}
