import { sessionTrail } from "@/components/breadcrumbs";
import PageHeader from "@/components/page-header";
import { fullName } from "@/lib/presentation/person";
import type { SessionStatus } from "@/lib/prisma/client";
import type { ReactNode } from "react";
import { SessionSteps } from "./session-steps";

/**
 * Header of the three session pages (Prima, Durante, Riscontri): the step
 * title with the candidate, position · phase, the trail and the step track.
 */
export function SessionPageHeader({
  step,
  session,
  actions,
}: {
  /** "Sessione", "Live" or "Riscontri" */
  step: string;
  session: {
    id: string;
    status: SessionStatus;
    candidate: { firstName: string; lastName: string };
    position: { id: string; title: string };
    phase: { id: string; name: string };
  };
  actions?: ReactNode;
}) {
  return (
    <PageHeader
      title={`${step} · ${fullName(session.candidate)}`}
      description={`${session.position.title} · ${session.phase.name}`}
      breadcrumbs={sessionTrail({
        sessionId: session.id,
        positionId: session.position.id,
        positionTitle: session.position.title,
        positionPhaseId: session.phase.id,
        phaseName: session.phase.name,
      })}
      actionBtns={actions}
    >
      <SessionSteps sessionId={session.id} status={session.status} />
    </PageHeader>
  );
}
