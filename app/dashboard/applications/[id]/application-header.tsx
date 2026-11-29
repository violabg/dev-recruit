import { AddToPositionDialog } from "@/components/applications/add-to-position-dialog";
import { ApplicationStageBadge } from "@/components/applications/application-stage-badge";
import PageHeader from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  getApplicationDetail,
  getCandidateApplicationPositionIds,
} from "@/lib/data/applications";
import { getOpenPositionsForSelect } from "@/lib/data/positions";
import { applicationTrail } from "@/lib/utils/breadcrumbs";
import { cn } from "cn";
import { format } from "date-fns";
import { it } from "date-fns/locale";
import Link from "next/link";

type Props = {
  params: Promise<{ id: string }>;
};

/** Header band of the application: candidate, position and the allowed actions. */
export async function ApplicationHeader({ params }: Props) {
  const { id } = await params;
  const detail = await getApplicationDetail(id);

  if (!detail) {
    return (
      <div className="flex flex-col justify-center items-center h-100">
        <p className="font-medium text-lg">Candidatura non trovata</p>
        <Link
          href="/dashboard/positions"
          className={cn("mt-4", buttonVariants({ variant: "outline", size: "sm" }))}
        >
          Vai alle posizioni
        </Link>
      </div>
    );
  }

  const candidateName = `${detail.candidate.firstName} ${detail.candidate.lastName}`.trim();
  const [openPositions, appliedPositionIds] = await Promise.all([
    getOpenPositionsForSelect(),
    getCandidateApplicationPositionIds(detail.candidate.id),
  ]);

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
            href={`/dashboard/positions/${detail.position.id}`}
            className="text-primary-ink hover:underline"
          >
            {detail.position.title}
          </Link>
          <span aria-hidden className="text-muted-foreground">
            ·
          </span>
          <span className="text-muted-foreground">
            candidato dal {format(detail.createdAt, "d MMMM", { locale: it })}
          </span>
          <span aria-hidden className="text-muted-foreground">
            ·
          </span>
          <ApplicationStageBadge stage={detail.stage} />
          <span aria-hidden className="text-muted-foreground">
            ·
          </span>
          <span className="text-muted-foreground">
            Responsabile: {detail.position.ownerName}
          </span>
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
            href={`/dashboard/candidates/${detail.candidate.id}`}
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
