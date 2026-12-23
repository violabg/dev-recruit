import { SessionLiveMode } from "@/components/sessions/session-live-mode";
import { SessionPageHeader } from "@/components/sessions/session-page-header";
import { requireViewer } from "@/lib/auth-server";
import { getSessionLive } from "@/lib/data/sessions";
import { viewerOf } from "@/lib/services/visibility";
import { notFound } from "next/navigation";
import { io } from "next/cache";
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
  const { sessionId } = await params;
  const user = await requireViewer();
  await io(); // live read
  const session = await getSessionLive(sessionId, viewerOf(user));

  if (!session) notFound();

  return (
    <div className="flex flex-col gap-6">
      <SessionPageHeader step="Live" session={session} />
      <SessionLiveMode
        session={session}
        isInterviewer={session.isInterviewer}
        viewerId={user.id}
      />
    </div>
  );
}
