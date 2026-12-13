import { routes } from "@/lib/routes";
import { fullName } from "@/lib/presentation/person";
import { formatDayMonth } from "@/lib/utils/dates";
import { AddToPositionDialog } from "@/components/applications/add-to-position-dialog";
import { ApplicationStageBadge } from "@/components/applications/application-stage-badge";
import PageHeader from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  getApplicationFor,
  getCandidateApplicationPositionIds,
} from "@/lib/data/applications";
import { viewerOf } from "@/lib/services/visibility";
import { getOpenPositionsForSelect } from "@/lib/data/positions";
import { applicationTrail } from "@/components/breadcrumbs";
import { cn } from "cn";
import Link from "next/link";
import { connection } from "next/server";
import { ResponsibleLabel, turnLabel } from "@/components/people/person-label";
import { applicationTurn } from "@/lib/utils/application-turn";
import { getCurrentUser } from "@/lib/auth-server";

type Props = {
  params: Promise<{ id: string }>;
};

/** Header band of the application: candidate, position and the allowed actions. */
export async function ApplicationHeader({ params }: Props) {
  const { id } = await params;
  // The viewer is a request value: what they read and "tu" for the responsible
  await connection();
  const user = await getCurrentUser();
  const viewerId = user?.id ?? "";
  const detail = await getApplicationFor(id, viewerOf(user));

  if (!detail) {
    return (
      <div className="flex flex-col justify-center items-center h-100">
        <p className="font-medium text-lg">Candidatura non trovata</p>
        <Link
          href={routes.positions()}
          className={cn("mt-4", buttonVariants({ variant: "outline", size: "sm" }))}
        >
          Vai alle posizioni
        </Link>
      </div>
    );
  }

  const candidateName = fullName(detail.candidate);

  // An interviewer reads the candidate and their own sessions only
  if (detail.access === "interviewer") {
    return (
      <PageHeader
        title={candidateName}
        breadcrumbs={applicationTrail({
          id,
          candidateName,
          position: detail.position,
        })}
        info={
          <Link
            href={routes.position(detail.position.id, "percorso")}
            className="text-primary-ink hover:underline"
          >
            {detail.position.title}
          </Link>
        }
      />
    );
  }

  const [openPositions, appliedPositionIds] = await Promise.all([
    getOpenPositionsForSelect(),
    getCandidateApplicationPositionIds(detail.candidate.id),
  ]);

  const turn = applicationTurn(detail);
  const applied = new Set(appliedPositionIds);
  const availablePositions = openPositions.filter(
    (position) => !applied.has(position.id),
  );

  return (
    <PageHeader
      title={candidateName}
      breadcrumbs={applicationTrail({
        id,
        candidateName,
        position: detail.position,
      })}
      info={
        <>
          <Link
            href={routes.position(detail.position.id)}
            className="text-primary-ink hover:underline"
          >
            {detail.position.title}
          </Link>
          <span aria-hidden className="text-muted-foreground">
            ·
          </span>
          <span className="text-muted-foreground">
            candidato dal {formatDayMonth(detail.createdAt)}
          </span>
          <span aria-hidden className="text-muted-foreground">
            ·
          </span>
          <ApplicationStageBadge stage={detail.stage} />
          <span aria-hidden className="text-muted-foreground">
            ·
          </span>
          <ResponsibleLabel
            owner={{ id: detail.position.ownerId, name: detail.position.ownerName }}
            viewerId={viewerId}
          />
          {turn && (
            <>
              <span aria-hidden className="text-muted-foreground">
                ·
              </span>
              <span
                className={cn(
                  "font-medium",
                  turn.people.some((person) => person.id === viewerId)
                    ? "text-primary-ink"
                    : "text-foreground",
                )}
              >
                {turnLabel(turn, viewerId)}
              </span>
            </>
          )}
          {detail.candidate.doNotContact && (
            <Badge className="bg-destructive/10 text-destructive">
              Non ricontattare
            </Badge>
          )}
        </>
      }
      actionBtns={
        <>
          <Link
            href={routes.candidate(detail.candidate.id)}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "inline-flex",
            )}
          >
            Profilo candidato
          </Link>
          {detail.stage === "rejected" && availablePositions.length > 0 && (
            <AddToPositionDialog
              applicationId={detail.id}
              positions={availablePositions}
              doNotContact={detail.candidate.doNotContact}
              doNotContactNote={detail.candidate.doNotContactNote}
              trigger={
                <span className={buttonVariants({ variant: "outline", size: "sm" })}>
                  Aggiungi a un&apos;altra posizione
                </span>
              }
            />
          )}
        </>
      }
    />
  );
}
