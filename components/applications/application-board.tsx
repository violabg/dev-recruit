import { APPLICATION_PHASE_STATUS_PRESENTATION } from "@/components/applications/application-phase-presentation";
import {
  BOARD_CLOSED_LABEL,
  WAITING_FOR_YOU_LABEL,
} from "@/components/applications/application-stage";
import { UNPREPARED_PHASE_LABEL } from "@/components/positions/phase-presentation";
import { turnLabel } from "@/components/people/person-label";
import { Badge } from "@/components/ui/badge";
import type { ApplicationCard } from "@/lib/data/applications";
import type { PositionPhaseRow } from "@/lib/data/position-phases";
import { boardColumnOf } from "@/lib/utils/application-stage";
import Link from "next/link";

type Column = {
  key: string;
  title: string;
  /** Phase columns: the phase preparation */
  href?: string;
  unprepared?: boolean;
};

/**
 * Board of a position: Triage, one column per phase of the path, Chiuse. Cards
 * are never dragged; a card that waits for the current actor carries exactly
 * one "Tocca a te" marker.
 */
export function ApplicationBoard({
  positionId,
  applications,
  phases,
  waitingIds,
  viewerId,
}: {
  positionId: string;
  applications: ApplicationCard[];
  phases: PositionPhaseRow[];
  waitingIds: Set<string>;
  /** The viewer, named "te" in the next turn */
  viewerId: string;
}) {
  const columns: Column[] = [
    { key: "triage", title: "Triage" },
    ...phases.map((phase) => ({
      key: `phase:${phase.id}`,
      title: phase.name,
      href: `/dashboard/positions/${positionId}/phases/${phase.id}`,
      unprepared: !phase.isPrepared,
    })),
    { key: "closed", title: BOARD_CLOSED_LABEL },
  ];

  if (applications.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Nessuna candidatura: aggiungi un candidato o condividi il modulo
        pubblico.
      </p>
    );
  }

  return (
    <div className="flex gap-4 overflow-x-auto pb-2">
      {columns.map((column) => {
        const cards = applications.filter(
          (card) =>
            boardColumnOf({
              stage: card.stage,
              currentPhase: card.currentPhase,
            }) === column.key,
        );

        return (
          <section
            key={column.key}
            aria-label={column.title}
            className="flex flex-col gap-3 bg-muted/40 p-3 rounded-xl min-w-64 w-72 shrink-0"
          >
            <header className="flex flex-col gap-1">
              <h3 className="font-display font-semibold text-heading">
                {column.href ? (
                  <Link href={column.href as never} className="hover:underline">
                    {column.title}
                  </Link>
                ) : (
                  column.title
                )}
                <span className="ml-2 font-sans font-normal text-muted-foreground text-sm">
                  {cards.length}
                </span>
              </h3>
              {column.href && (
                <Link
                  href={column.href as never}
                  className={
                    column.unprepared
                      ? "font-medium text-warning text-xs hover:underline"
                      : "text-muted-foreground text-xs hover:underline"
                  }
                >
                  {column.unprepared ? UNPREPARED_PHASE_LABEL : "Preparazione"}
                </Link>
              )}
            </header>

            <ul className="flex flex-col gap-2">
              {cards.map((card) => {
                const status = card.currentPhase
                  ? APPLICATION_PHASE_STATUS_PRESENTATION[
                      card.currentPhase.status
                    ]
                  : null;

                return (
                  <li key={card.applicationId}>
                    <Link
                      href={`/dashboard/applications/${card.applicationId}` as never}
                      className="flex flex-col gap-1 bg-card hover:bg-muted/60 p-3 border rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {status && (
                          <span
                            aria-hidden
                            className={`size-2 rounded-full ${status.dot}`}
                          />
                        )}
                        <span className="font-medium truncate">
                          {card.candidateName}
                        </span>
                      </span>
                      <span className="flex items-center gap-2">
                        {status && (
                          <span className="text-muted-foreground text-xs">
                            {status.label}
                          </span>
                        )}
                        {waitingIds.has(card.applicationId) && (
                          <Badge className="bg-primary/10 text-primary-ink">
                            {WAITING_FOR_YOU_LABEL}
                          </Badge>
                        )}
                      </span>
                      {card.turn && !waitingIds.has(card.applicationId) && (
                        <span className="text-muted-foreground text-xs truncate">
                          {turnLabel(card.turn, viewerId)}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
