import { SessionLiveMode } from "@/components/sessions/session-live-mode";
import PageHeader from "@/components/page-header";
import { SessionSteps } from "@/components/sessions/session-steps";
import { getCurrentUser } from "@/lib/auth-server";
import { getSessionLive } from "@/lib/data/sessions";
import { sessionTrail } from "@/lib/utils/breadcrumbs";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { SessionPageSkeleton } from "../fallbacks";

type Props = { params: Promise<{ sessionId: string }> };

/** Live session during the call. */
export default function SessionLivePage({ params }: Props) {
  return (
    <Suspense fallback={<SessionPageSkeleton />}>
      <SessionLiveContent params={params} />
    </Suspense>
  );
}

async function SessionLiveContent({ params }: Props) {
  await connection();

  const { sessionId } = await params;
  const user = await getCurrentUser();
  const session = await getSessionLive(sessionId, user?.id ?? "");

  if (!session) notFound();

  const candidateName = `${session.candidate.firstName} ${session.candidate.lastName}`.trim();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Live · ${candidateName}`}
        description={`${session.position.title} · ${session.phase.name}`}
        breadcrumbs={sessionTrail({
          sessionId,
          positionId: session.position.id,
          positionTitle: session.position.title,
          phaseName: session.phase.name,
        })}
      >
        <SessionSteps sessionId={sessionId} status={session.status} />
      </PageHeader>
      <SessionLiveMode
        session={session}
        isInterviewer={session.isInterviewer}
      />
    </div>
  );
}
