import { MineToggle } from "@/components/dashboard/mine-toggle";
import {
  AgendaList,
  type AgendaEmptyKind,
} from "@/components/sessions/agenda-list";
import { AgendaToSchedule } from "@/components/sessions/agenda-to-schedule";
import { AgendaListSkeleton } from "@/components/sessions/agenda-list-skeleton";
import PageHeader from "@/components/page-header";
import { getCurrentUser } from "@/lib/auth-server";
import { getActionCenterForUser } from "@/lib/data/applications";
import { getAgendaSessions } from "@/lib/data/sessions";
import { connection } from "next/server";
import { Suspense } from "react";

type AgendaSearchParams = Promise<{ mine?: string }>;

/** Agenda of the sessions scheduled and in progress. */
export default function AgendaPage({
  searchParams,
}: {
  searchParams: AgendaSearchParams;
}) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Agenda" description="Sessioni pianificate e in corso" />

      <Suspense fallback={<AgendaListSkeleton />}>
        <AgendaBody searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/**
 * The toggle and the agenda. The request values are read here, inside
 * Suspense: an interviewer always sees only their own sessions; anyone else
 * also sees the phases of their positions still waiting for a session.
 */
async function AgendaBody({
  searchParams,
}: {
  searchParams: AgendaSearchParams;
}) {
  const { mine } = await searchParams;
  await connection();

  const now = new Date();
  const user = await getCurrentUser();
  const isInterviewer = user?.actor === "interviewer";
  const [rows, actions] = await Promise.all([
    getAgendaSessions(),
    user && !isInterviewer
      ? getActionCenterForUser(user, { now })
      : Promise.resolve(null),
  ]);
  const toSchedule = actions?.data.withoutSession ?? [];

  const sessions =
    isInterviewer
      ? rows.filter((row) =>
          row.interviewers.some(
            (interviewer) => interviewer.userId === user.id,
          ),
        )
      : mine === "1" && user
        ? rows.filter(
            (row) =>
              row.ownerId === user.id ||
              row.interviewers.some(
                (interviewer) => interviewer.userId === user.id,
              ),
          )
        : rows;

  const empty: AgendaEmptyKind = isInterviewer
    ? "interviewer"
    : rows.length > 0
      ? "mine-filtered"
      : toSchedule.length > 0
        ? "owner-to-schedule"
        : "owner";

  return (
    <>
      <AgendaToSchedule rows={toSchedule} />
      {!isInterviewer && <MineToggle />}
      <AgendaList
        sessions={sessions}
        now={now}
        viewerId={user?.id ?? ""}
        empty={empty}
      />
    </>
  );
}
