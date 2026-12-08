import { MineToggle } from "@/components/dashboard/mine-toggle";
import { AgendaList } from "@/components/sessions/agenda-list";
import { AgendaListSkeleton } from "@/components/sessions/agenda-list-skeleton";
import PageHeader from "@/components/page-header";
import { getCurrentUser } from "@/lib/auth-server";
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
 * Suspense: an interviewer always sees only their own sessions.
 */
async function AgendaBody({
  searchParams,
}: {
  searchParams: AgendaSearchParams;
}) {
  const { mine } = await searchParams;
  await connection();

  const user = await getCurrentUser();
  const rows = await getAgendaSessions();

  const sessions =
    user?.actor === "interviewer"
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

  return (
    <>
      {user?.actor !== "interviewer" && <MineToggle />}
      <AgendaList
        sessions={sessions}
        now={new Date()}
        viewerId={user?.id ?? ""}
      />
    </>
  );
}
