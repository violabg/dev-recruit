import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { peopleNames, personName } from "@/components/people/person-label";
import type { AgendaSession } from "@/lib/data/sessions";
import { SESSION_STATUS_PRESENTATION } from "@/components/sessions/session-presentation";
import { APP_TIME_ZONE, dayKey } from "@/lib/utils/session-calendar";
import { CalendarDays } from "lucide-react";
import Link from "next/link";

const timeFormat = new Intl.DateTimeFormat("it-IT", {
  timeZone: APP_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
});

const dayFormat = new Intl.DateTimeFormat("it-IT", {
  timeZone: APP_TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
});

/** Agenda of the sessions scheduled and in progress, grouped by day. */
export function AgendaList({
  sessions,
  now,
  viewerId,
}: {
  sessions: AgendaSession[];
  now: Date;
  /** The viewer, shown as "tu" */
  viewerId: string;
}) {
  if (sessions.length === 0) {
    return (
      <Empty className="border h-[240px]">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CalendarDays />
          </EmptyMedia>
          <EmptyTitle>Nessuna sessione pianificata</EmptyTitle>
          <EmptyDescription>
            Le sessioni si pianificano dalla pagina della candidatura.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const today = dayKey(now);
  const tomorrow = dayKey(new Date(now.getTime() + 24 * 60 * 60 * 1000));
  const groups = new Map<string, AgendaSession[]>();

  for (const session of [...sessions].sort(
    (a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime(),
  )) {
    const key =
      session.status === "in_progress" ? today : dayKey(session.scheduledAt);
    const rows = groups.get(key) ?? [];
    rows.push(session);
    groups.set(key, rows);
  }

  return (
    <div className="flex flex-col gap-6">
      {[...groups.entries()].map(([key, rows]) => (
        <Card key={key}>
          <CardHeader>
            <CardTitle>
              {key === today
                ? "Oggi"
                : key === tomorrow
                  ? "Domani"
                  : dayFormat.format(rows[0].scheduledAt)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y">
              {rows.map((session) => {
                const status = SESSION_STATUS_PRESENTATION[session.status];
                return (
                  <li
                    key={session.sessionId}
                    className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 lg:flex-row lg:items-center"
                  >
                    <span className="w-14 shrink-0 font-mono text-sm tabular-nums">
                      {timeFormat.format(session.scheduledAt)}
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <Link
                        href={`/dashboard/sessions/${session.sessionId}` as never}
                        className="truncate font-medium hover:underline"
                      >
                        {session.candidateName} · {session.positionTitle}
                      </Link>
                      <span className="text-muted-foreground text-sm">
                        {session.phaseName} · {session.durationMinutes} min
                      </span>
                      <span className="truncate text-muted-foreground text-sm">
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
                        href={`/dashboard/sessions/${session.sessionId}` as never}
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
