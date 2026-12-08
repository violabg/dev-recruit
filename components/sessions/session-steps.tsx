import { routes } from "@/lib/routes";
import { StationTrack, type Station, type StationState } from "@/components/flow";
import type { SessionStatus } from "@/lib/prisma/client";

const STEP_STATES: Record<SessionStatus, [StationState, StationState, StationState]> = {
  scheduled: ["current", "todo", "todo"],
  in_progress: ["done", "current", "todo"],
  completed: ["done", "done", "current"],
  cancelled: ["todo", "todo", "todo"],
  no_show: ["todo", "todo", "todo"],
};

/**
 * The three steps of a phase session in its header band: before the call,
 * during the call, feedback. The status of the session sets the current step;
 * a step already reachable is a link.
 */
export function SessionSteps({
  sessionId,
  status,
}: {
  sessionId: string;
  status: SessionStatus;
}) {
  const [before, during, feedback] = STEP_STATES[status];
  const base = routes.session(sessionId);
  const started = status === "in_progress" || status === "completed";

  const stations: Station[] = [
    { key: "before", label: "Prima della call", state: before, href: base },
    {
      key: "during",
      label: "Durante la call",
      state: during,
      href: started ? routes.sessionLive(sessionId) : undefined,
    },
    {
      key: "feedback",
      label: "Riscontri",
      state: feedback,
      href: started ? routes.sessionFeedback(sessionId) : undefined,
    },
  ];

  return (
    <StationTrack
      stations={stations}
      label="Passi della sessione"
      className="max-w-2xl"
    />
  );
}
