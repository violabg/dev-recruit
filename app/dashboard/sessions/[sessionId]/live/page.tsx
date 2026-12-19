import { SessionLiveMode } from "@/components/sessions/session-live-mode";
import { SessionPageHeader } from "@/components/sessions/session-page-header";
import { getCurrentUser } from "@/lib/auth-server";
import { getSessionLive } from "@/lib/data/sessions";
import { viewerOf } from "@/lib/services/visibility";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { SessionLiveSkeleton } from "../fallbacks";

type Props = { params: Promise<{ sessionId: string }> };

/** Live session during the call. */
export default function SessionLivePage({ params }: Props) {
  return (
    <Suspense fallback={<SessionLiveSkeleton />}>
      <SessionLiveContent params={params} />
    </Suspense>
  );
}

async function SessionLiveContent({ params }: Props) {
  await connection();

  const { sessionId } = await params;
  const user = await getCurrentUser();
  const session = await getSessionLive(sessionId, viewerOf(user));

  if (!session) notFound();

  return (
    <div className="flex flex-col gap-6">
      <SessionPageHeader step="Live" session={session} />
      <SessionLiveMode
        session={session}
        isInterviewer={session.isInterviewer}
      />
    </div>
  );
}
