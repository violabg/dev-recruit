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
import { PositionPathTrack } from "@/components/positions/position-path-track";
import { getApplicationsByPosition } from "@/lib/data/applications";
import { getPositionPhases } from "@/lib/data/position-phases";
import { getPositionById } from "@/lib/data/positions";
import { boardColumnOf } from "@/lib/utils/application-stage";
import { formatDate } from "@/lib/utils/dates";
import { positionTrail } from "@/components/breadcrumbs";
import { Edit } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { ResponsibleLabel } from "@/components/people/person-label";
import { getCurrentUser } from "@/lib/auth-server";

type Props = {
  params: Promise<{ id: string }>;
};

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
  // The viewer is a request value: "tu" when the viewer is the responsible
  await connection();
  const [phases, user] = await Promise.all([
    getPositionPhases(id),
    getCurrentUser(),
  ]);
  const viewerId = user?.id ?? "";
  const isInterviewer = user?.actor === "interviewer";
  const counts: Record<string, number> = {};
  if (!isInterviewer) {
    const applications = await getApplicationsByPosition(id);
    for (const card of applications) {
      const column = boardColumnOf({
        stage: card.stage,
        currentPhase: card.currentPhase,
      });
      counts[column] = (counts[column] ?? 0) + 1;
    }
  }

  return (
    <PageHeader
      title={position.title}
      breadcrumbs={positionTrail(position)}
      info={
        <>
          <Badge className={cn("w-fit", status.badge)}>{status.label}</Badge>
          <ResponsibleLabel
            owner={position.owner}
            viewerId={viewerId}
            className="text-sm"
          />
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
        isInterviewer ? undefined : (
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

            {Object.keys(counts).length === 0 && <DeleteWithConfirm
              deleteAction={deletePositionAction.bind(null, position.id)}
              redirectTo={routes.positions()}
              description="Questa azione non può essere annullata. Una posizione con candidature non si può eliminare: chiudila."
              errorMessage="Errore durante l'eliminazione della posizione"
            />}
          </>
        )
      }
    >
      <PositionPathTrack
        positionId={position.id}
        phases={phases}
        counts={counts}
        showCounts={!isInterviewer}
      />
    </PageHeader>
  );
}
