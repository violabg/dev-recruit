import type { Route } from "next";
import { routes } from "@/lib/routes";
import {
  APPLICATION_PHASE_STATUS_PRESENTATION,
  phaseProgressLabel,
} from "@/lib/presentation/application-phase";
import {
  BOARD_CLOSED_LABEL,
  getApplicationStagePresentation,
  WAITING_FOR_YOU_LABEL,
} from "@/lib/presentation/application-stage";
import { UNPREPARED_PHASE_LABEL } from "@/lib/presentation/phase";
import { turnLabel } from "@/components/people/person-label";
import {
  ScrollArea,
  ScrollAreaContent,
  ScrollAreaScrollbar,
  ScrollAreaThumb,
  ScrollAreaViewport,
} from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import type { ApplicationCard } from "@/lib/data/applications";
import type { PositionPhaseRow } from "@/lib/data/position-phases";
import type { PositionStatus } from "@/lib/schemas";
import { boardColumnOf } from "@/lib/utils/application-stage";
import { Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

type Column = {
  key: string;
  title: string;
  /** Phase columns: the phase preparation */
  href?: Route;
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
  positionStatus = "open",
  emptyActions,
}: {
  positionId: string;
  applications: ApplicationCard[];
  phases: PositionPhaseRow[];
  waitingIds: Set<string>;
  /** The viewer, named "te" in the next turn */
  viewerId: string;
  positionStatus?: PositionStatus;
  /** Optional contextual CTAs shown in the empty state */
  emptyActions?: ReactNode;
}) {
  const columns: Column[] = [
    { key: "triage", title: "Triage" },
    ...phases.map((phase) => ({
      key: `phase:${phase.id}`,
      title: phase.name,
      href: routes.positionPhase(positionId, phase.id),
      unprepared: !phase.isPrepared,
    })),
    { key: "closed", title: BOARD_CLOSED_LABEL },
  ];

  if (applications.length === 0) {
    const emptyTitle =
      positionStatus === "draft"
        ? "Posizione in bozza"
        : positionStatus === "closed"
          ? "Nessuna candidatura"
          : "Nessuna candidatura ancora";
    const emptyText =
      positionStatus === "draft"
        ? "La posizione è in bozza: pubblicala per ricevere o aggiungere candidature."
        : positionStatus === "closed"
          ? "La posizione è chiusa e non ha candidature."
          : "Nessuna candidatura: aggiungi un candidato, associa dal bacino o condividi il link pubblico.";

    return (
      <Empty className="border bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Users />
          </EmptyMedia>
          <EmptyTitle>{emptyTitle}</EmptyTitle>
          <EmptyDescription>{emptyText}</EmptyDescription>
        </EmptyHeader>
        {emptyActions && (
          <EmptyContent className="flex-row flex-wrap justify-center gap-2">
            {emptyActions}
          </EmptyContent>
        )}
      </Empty>
    );
  }

  return (
    <ScrollArea type="auto" className="w-full">
      <ScrollAreaViewport
        role="region"
        aria-label="Tabellone candidature"
        className="pb-3"
      >
        <ScrollAreaContent className="flex gap-3">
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
            className="flex flex-col gap-3 flex-1 bg-muted/40 p-3 rounded-xl min-w-60 @3xl/page:min-w-44"
          >
            <header className="flex flex-col gap-1">
              <h3 className="font-display font-semibold text-heading">
                {column.href ? (
                  <Link href={column.href} className="hover:underline">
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
                  href={column.href}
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
                const isClosed = column.key === "closed";
                const closedPresentation = isClosed
                  ? getApplicationStagePresentation(card.stage)
                  : null;
                const status = card.currentPhase
                  ? APPLICATION_PHASE_STATUS_PRESENTATION[
                      card.currentPhase.status
                    ]
                  : null;
                const dotClass = closedPresentation
                  ? closedPresentation.dot
                  : status?.dot;
                const statusLabel = closedPresentation
                  ? closedPresentation.label
                  : card.finalPending
                    ? "Decisione finale"
                    : card.currentPhase
                      ? phaseProgressLabel(
                          card.currentPhase.status,
                          card.turn?.action === "riscontro",
                        )
                      : null;
                const waiting = waitingIds.has(card.applicationId);

                return (
                  <li key={card.applicationId}>
                    <Link
                      href={routes.application(card.applicationId)}
                      className="flex flex-col gap-1 bg-card hover:bg-muted/60 p-3 border rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {dotClass && (
                          <span
                            aria-hidden
                            className={`size-2 rounded-full ${dotClass}`}
                          />
                        )}
                        <span className="min-w-0 font-medium wrap-anywhere">
                          {card.candidateName}
                        </span>
                      </span>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        {statusLabel && (
                          <span className="text-muted-foreground text-xs">
                            {statusLabel}
                          </span>
                        )}
                        {waiting && (
                          <Badge className="bg-primary/10 text-primary-ink">
                            {WAITING_FOR_YOU_LABEL}
                          </Badge>
                        )}
                      </span>
                      {card.turn && (
                        <span className="text-muted-foreground text-xs">
                          {waiting
                            ? card.turn.action
                            : turnLabel(card.turn, viewerId)}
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
        </ScrollAreaContent>
      </ScrollAreaViewport>
      <ScrollAreaScrollbar orientation="horizontal">
        <ScrollAreaThumb />
      </ScrollAreaScrollbar>
    </ScrollArea>
  );
}
