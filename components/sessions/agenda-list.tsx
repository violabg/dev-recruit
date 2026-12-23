import { routes } from "@/lib/routes";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { peopleNames, personName } from "@/components/people/person-label";
import type { AgendaSession } from "@/lib/data/sessions";
import {
  OVERDUE_SESSION_PRESENTATION,
  SESSION_STATUS_PRESENTATION,
} from "@/lib/presentation/session";
import { formatDayMonth, formatTime, formatWeekday } from "@/lib/utils/dates";
import { isSessionOverdue } from "@/lib/utils/session-status";
import { dayKey } from "@/lib/utils/session-calendar";
import { CalendarDays } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

/**
 * Why the agenda is empty for the viewer: an interviewer waits to be added
 * to a session; a responsabile schedules from the application (with phases
 * waiting listed above, or none); "Solo i miei" may hide the others' sessions.
 */
export type AgendaEmptyKind =
  | "interviewer"
  | "owner"
  | "owner-to-schedule"
  | "mine-filtered";

const EMPTY_COPY: Record<
  AgendaEmptyKind,
  { title: string; description: string; link?: { href: Route; label: string } }
> = {
  interviewer: {
    title: "Nessuna sessione con te",
    description:
      "Le sessioni le pianifica il responsabile della posizione e ti indica come intervistatore: da quel momento le trovi qui e in Le mie azioni.",
    link: { href: routes.home(), label: "Le mie azioni" },
  },
  owner: {
    title: "Nessuna sessione pianificata",
    description:
      "Nessuna candidatura delle tue posizioni aspetta una sessione. Quando una fase è pronta, apri la candidatura dalla posizione e usa Pianifica sessione.",
    link: { href: routes.positions(), label: "Vai alle posizioni" },
  },
  "owner-to-schedule": {
    title: "Nessuna sessione pianificata",
    description:
      "Le candidature in Da pianificare aspettano una sessione: scegline una e pianificala.",
  },
  "mine-filtered": {
    title: "Nessuna sessione tua",
    description:
      'Non sei responsabile né intervistatore di nessuna sessione in agenda. Togli "Solo i miei" per vederle tutte.',
  },
};

function AgendaEmpty({ empty }: { empty: AgendaEmptyKind }) {
  const copy = EMPTY_COPY[empty];
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <CalendarDays />
        </EmptyMedia>
        <EmptyTitle>{copy.title}</EmptyTitle>
        <EmptyDescription>{copy.description}</EmptyDescription>
      </EmptyHeader>
      {copy.link && (
        <EmptyContent>
          <Link
            href={copy.link.href}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            {copy.link.label}
          </Link>
        </EmptyContent>
      )}
    </Empty>
  );
}

/** The group of the planned sessions whose time went by, before every day */
const OVERDUE = "overdue";

/** Agenda of the sessions scheduled and in progress, grouped by day. */
export function AgendaList({
  sessions,
  now,
  viewerId,
  empty = "owner",
}: {
  sessions: AgendaSession[];
  now: Date;
  /** The viewer, shown as "tu" */
  viewerId: string;
  /** Which empty state explains the next step to the viewer */
  empty?: AgendaEmptyKind;
}) {
  if (sessions.length === 0) {
    return <AgendaEmpty empty={empty} />;
  }

  const today = dayKey(now);
  const tomorrow = dayKey(new Date(now.getTime() + 24 * 60 * 60 * 1000));
  const groups = new Map<string, AgendaSession[]>([[OVERDUE, []]]);

  for (const session of [...sessions].sort(
    (a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime(),
  )) {
    const key = isSessionOverdue(session, now)
      ? OVERDUE
      : session.status === "in_progress"
        ? today
        : dayKey(session.scheduledAt);
    const rows = groups.get(key) ?? [];
    rows.push(session);
    groups.set(key, rows);
  }

  return (
    <div className="flex flex-col gap-6">
      {[...groups.entries()].filter(([, rows]) => rows.length > 0).map(([key, rows]) => (
        <Card
          key={key}
          className={
            key === OVERDUE
              ? "border-s-4 border-s-warning"
              : key === today
                ? "border-s-4 border-s-primary"
                : undefined
          }
        >
          <CardHeader>
            <CardTitle>
              {key === OVERDUE
                ? OVERDUE_SESSION_PRESENTATION.label
                : key === today
                  ? "Oggi"
                  : key === tomorrow
                    ? "Domani"
                    : formatWeekday(rows[0].scheduledAt)}
            </CardTitle>
            {key === OVERDUE && (
              <p className="text-muted-foreground text-sm">
                L&apos;orario è passato e nessuno le ha iniziate: apri la
                sessione per iniziarla, riprogrammarla o segnare Non presentato.
              </p>
            )}
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y">
              {rows.map((session) => {
                const status =
                  key === OVERDUE
                    ? OVERDUE_SESSION_PRESENTATION
                    : SESSION_STATUS_PRESENTATION[session.status];
                return (
                  <li
                    key={session.sessionId}
                    className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 @5xl/page:flex-row @5xl/page:items-center"
                  >
                    <span className="w-14 shrink-0 font-mono text-sm tabular-nums">
                      {key === OVERDUE && (
                        <span className="block">
                          {formatDayMonth(session.scheduledAt)}
                        </span>
                      )}
                      {formatTime(session.scheduledAt)}
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <Link
                        href={routes.session(session.sessionId)}
                        className="font-semibold text-heading wrap-anywhere hover:underline"
                      >
                        {session.candidateName} · {session.positionTitle}
                      </Link>
                      <span className="text-muted-foreground text-sm">
                        {session.phaseName} · {session.durationMinutes} min
                      </span>
                      <span className="wrap-anywhere text-muted-foreground text-sm">
                        Intervistatori:{" "}
                        {peopleNames(
                          session.interviewers.map((interviewer) => ({
                            id: interviewer.userId,
                            name: interviewer.name,
                          })),
                          viewerId,
                        )}{" "}
                        · Responsabile:{" "}
                        {personName(
                          { id: session.ownerId, name: session.ownerName },
                          viewerId,
                        )}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge className={status.badge}>{status.label}</Badge>
                      <Link
                        href={routes.session(session.sessionId)}
                        className={buttonVariants({ variant: "outline", size: "sm" })}
                      >
                        Apri
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
