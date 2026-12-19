import { candidateViewer } from "@/app/dashboard/candidates/access";
import { routes } from "@/lib/routes";
import { fullName } from "@/lib/presentation/person";
import { cn } from "cn";
import { ApplicationStageBadge } from "@/components/applications/application-stage-badge";
import PageHeader from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { DeleteWithConfirm } from "@/components/ui/delete-with-confirm";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { deleteCandidateAction } from "@/lib/actions/candidates";
import { SECTIONS } from "@/components/dashboard/sections";
import { getCandidateWithDetails } from "@/lib/data/candidates";
import { sectionTrail } from "@/components/breadcrumbs";
import { furthestApplication } from "@/lib/utils/application-stage";
import { Edit } from "lucide-react";
import Link from "next/link";

type Props = {
  params: Promise<{ id: string }>;
};

export async function CandidateHeader({ params }: Props) {
  const viewer = await candidateViewer();
  const { id } = await params;
  const candidate = await getCandidateWithDetails(id);

  if (!candidate) {
    return (
      <div className="flex flex-col justify-center items-center h-100">
        <p className="font-medium text-lg">Candidato non trovato</p>
        <Link
          href={routes.candidates()}
          className={cn("mt-4", buttonVariants({ variant: "outline", size: "sm" }))}
        >
          Vai ai candidati
        </Link>
      </div>
    );
  }

  const candidateName = fullName(candidate);
  const furthest = furthestApplication(candidate.applications);

  return (
    <PageHeader
      title={candidateName}
      titleTransitionName={routes.candidate(candidate.id)}
      description="Profilo candidato"
      breadcrumbs={sectionTrail(SECTIONS.candidates, { label: candidateName })}
      info={
        <>
          {furthest && <ApplicationStageBadge stage={furthest.stage} />}
          {candidate.doNotContact &&
            (candidate.doNotContactNote ? (
              <Tooltip>
                <TooltipTrigger>
                  <span className="text-destructive text-sm">
                    Non ricontattare
                  </span>
                </TooltipTrigger>
                <TooltipContent>{candidate.doNotContactNote}</TooltipContent>
              </Tooltip>
            ) : (
              <span className="text-destructive text-sm">Non ricontattare</span>
            ))}
          <span className="text-muted-foreground text-sm">
            {candidate.email}
          </span>
        </>
      }
      actionBtns={
        <>
          <Link
            href={routes.candidateEdit(candidate.id)}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "inline-flex")}
          >
            <Edit className="mr-1 size-4" />
            Modifica
          </Link>
          {viewer.actor === "admin" && <DeleteWithConfirm
            deleteAction={deleteCandidateAction.bind(null, candidate.id)}
            redirectTo={routes.candidates()}
            description="Questa azione non può essere annullata. Il candidato e tutti i dati associati verranno eliminati permanentemente."
            errorMessage="Errore durante l'eliminazione del candidato"
          />}
        </>
      }
    />
  );
}
