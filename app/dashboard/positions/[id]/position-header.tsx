import { routes } from "@/lib/routes";
import { cn } from "cn";
import PageHeader from "@/components/page-header";
import { getPositionStatusPresentation } from "@/lib/presentation/position-status";
import { CopyApplyLinkButton } from "@/components/positions/copy-apply-link-button";
import { PositionStatusActions } from "@/components/positions/position-status-actions";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";

import { DeleteWithConfirm } from "@/components/ui/delete-with-confirm";
import { deletePositionAction } from "@/lib/actions/positions";
import {
  PositionPathTrack,
  PositionPathTrackPending,
} from "@/components/positions/position-path-track";
import { getApplicationsByPosition } from "@/lib/data/applications";
import {
  getPositionPhases,
  type PositionPhaseRow,
} from "@/lib/data/position-phases";
import { getPositionById } from "@/lib/data/positions";
import { boardColumnOf } from "@/lib/utils/application-stage";
import { formatDate } from "@/lib/utils/dates";
import { positionTrail } from "@/components/breadcrumbs";
import { Edit } from "lucide-react";
import Link from "next/link";
import {
  ResponsibleLabel,
  ResponsibleLabelSkeleton,
} from "@/components/people/person-label";
import { requireViewer } from "@/lib/auth-server";
import { Suspense } from "react";
import { PositionActionsSkeleton } from "./fallbacks";

type Props = {
  params: Promise<{ id: string }>;
};

type Position = NonNullable<Awaited<ReturnType<typeof getPositionById>>>;
type PositionOwner = Position["owner"];

/**
 * Header band of the position. What is the same for everyone (title, facts,
 * phases) is part of the prerendered page; what depends on the viewer arrives
 * in its own slots.
 */
export async function PositionHeader({ params }: Props) {
  const { id } = await params;
  const position = await getPositionById(id);

  if (!position) {
    return (
      <div className="flex flex-col justify-center items-center h-100">
        <p className="font-medium text-lg">Posizione non trovata</p>
        <Link
          href={routes.positions()}
          className={cn(
            "mt-4",
            buttonVariants({ variant: "outline", size: "sm" }),
          )}
        >
          Vai alle posizioni
        </Link>
      </div>
    );
  }

  const status = getPositionStatusPresentation(position.status);
  const phases = await getPositionPhases(id);

  return (
    <PageHeader
      title={position.title}
      titleTransitionName={routes.position(position.id)}
      breadcrumbs={positionTrail(position)}
      info={
        <>
          <Badge className={cn("w-fit", status.badge)}>{status.label}</Badge>
          <Suspense fallback={<ResponsibleLabelSkeleton className="text-sm" />}>
            <PositionResponsible owner={position.owner} />
          </Suspense>
          <span className="text-muted-foreground text-sm">
            {position.experienceLevel}
          </span>
          {position.contractType && (
            <span className="text-muted-foreground text-sm">
              {position.contractType}
            </span>
          )}
          <span className="text-muted-foreground text-sm">
            Creata il {formatDate(position.createdAt)}
          </span>
          {phases.length === 0 && (
            <Link
              href={routes.position(position.id, "percorso")}
              className="font-medium text-warning text-sm hover:underline"
            >
              Percorso vuoto: le candidature restano in triage finché non
              aggiungi le fasi
            </Link>
          )}
        </>
      }
      actionBtns={
        <Suspense fallback={<PositionActionsSkeleton />}>
          <PositionActions position={position} phases={phases} />
        </Suspense>
      }
    >
      <Suspense
        fallback={<PositionPathTrackPending positionId={id} phases={phases} />}
      >
        <PositionPath positionId={id} phases={phases} />
      </Suspense>
    </PageHeader>
  );
}

/** The responsible, "tu" when it is the viewer. */
async function PositionResponsible({ owner }: { owner: PositionOwner }) {
  const { id } = await requireViewer();
  return (
    <ResponsibleLabel owner={owner} viewerId={id} className="text-sm" />
  );
}

/** The actions on the position. An interviewer has none. */
async function PositionActions({
  position,
  phases,
}: {
  position: Position;
  phases: PositionPhaseRow[];
}) {
  const user = await requireViewer();
  if (user.actor === "interviewer") return null;
  const applications = await getApplicationsByPosition(position.id);

  return (
    <>
      <PositionStatusActions
        positionId={position.id}
        status={position.status}
        hasPhases={phases.length > 0}
        allPhasesPrepared={
          phases.length > 0 && phases.every((phase) => phase.isPrepared)
        }
      />
      {position.status === "open" && (
        <CopyApplyLinkButton positionId={position.id} />
      )}
      <Link
        href={routes.positionEdit(position.id)}
        className={cn(
          buttonVariants({ variant: "outline", size: "sm" }),
          "inline-flex",
        )}
      >
        <Edit className="mr-1 size-4" />
        Modifica
      </Link>

      {applications.length === 0 && (
        <DeleteWithConfirm
          deleteAction={deletePositionAction.bind(null, position.id)}
          redirectTo={routes.positions()}
          description="Questa azione non può essere annullata. Una posizione con candidature non si può eliminare: chiudila."
          errorMessage="Errore durante l'eliminazione della posizione"
        />
      )}
    </>
  );
}

/**
 * The path with its candidates. An interviewer sees the phases only
 * (independence view rule).
 */
async function PositionPath({
  positionId,
  phases,
}: {
  positionId: string;
  phases: PositionPhaseRow[];
}) {
  const user = await requireViewer();
  const isInterviewer = user.actor === "interviewer";
  const counts: Record<string, number> = {};
  if (!isInterviewer) {
    for (const card of await getApplicationsByPosition(positionId)) {
      const column = boardColumnOf({
        stage: card.stage,
        currentPhase: card.currentPhase,
      });
      counts[column] = (counts[column] ?? 0) + 1;
    }
  }

  return (
    <PositionPathTrack
      positionId={positionId}
      phases={phases}
      counts={counts}
      showCounts={!isInterviewer}
    />
  );
}
