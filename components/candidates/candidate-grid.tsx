"use client";

import { routes } from "@/lib/routes";
import { fullName } from "@/lib/presentation/person";
import { formatLongDate } from "@/lib/utils/dates";
import { ApplicationStageBadge } from "@/components/applications/application-stage-badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { EntityActionsMenu } from "@/components/ui/entity-actions-menu";
import { deleteCandidateAction } from "@/lib/actions/candidates";
import { CandidateWithRelations } from "@/lib/data/candidates";
import { furthestApplication } from "@/lib/utils/application-stage";
import {
  Briefcase,
  Calendar,
  Eye,
  Mail,
  User,
} from "lucide-react";
import Link from "next/link";

interface CandidateGridProps {
  candidates: CandidateWithRelations[];
}


// Get initials from firstName and lastName
function getInitials(firstName: string, lastName: string): string {
  const firstInitial = firstName?.[0] || "";
  const lastInitial = lastName?.[0] || "";
  return `${firstInitial}${lastInitial}`.toUpperCase();
}

// Candidate grid component
export function CandidateGrid({ candidates }: CandidateGridProps) {
  return (
    <div className="gap-4 grid @2xl/page:grid-cols-2 @5xl/page:grid-cols-3">
      {candidates.map((candidate) => {
        const activeApplications = candidate.applications;
        const furthest = furthestApplication(candidate.applications);

        return (
        <Card key={candidate.id} className="min-w-0 overflow-hidden">
          <CardHeader className="p-4">
            <div className="flex justify-between items-start gap-2 min-w-0">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <Avatar className="w-10 h-10 shrink-0">
                  <AvatarFallback>
                    {getInitials(candidate.firstName, candidate.lastName)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <h3 className="flex flex-wrap items-center gap-2 font-semibold">
                    {fullName(candidate)}
                    {candidate.doNotContact && (
                      <Badge className="bg-destructive/10 text-destructive">
                        Non ricontattare
                      </Badge>
                    )}
                  </h3>
                  <div className="flex items-center text-muted-foreground text-sm min-w-0">
                    <Mail className="mr-1 w-3 h-3 shrink-0" />
                    <span className="truncate" title={candidate.email}>
                      {candidate.email}
                    </span>
                  </div>
                </div>
              </div>
              <EntityActionsMenu
                entityId={candidate.id}
                entityLabel={fullName(candidate)}
                editHref={routes.candidateEdit(candidate.id)}
                deleteAction={deleteCandidateAction.bind(null, candidate.id)}
                deleteTitle="Elimina candidato"
                deleteDescription="Sei sicuro di voler eliminare questo candidato? Questa azione non può essere annullata."
                deleteErrorMessage="Errore durante l'eliminazione del candidato"
              >
                <DropdownMenuItem
                  render={
                    <Link href={routes.candidate(candidate.id)} />
                  }
                >
                  <User className="mr-1 size-4" />
                  Visualizza profilo
                </DropdownMenuItem>

              </EntityActionsMenu>
            </div>
          </CardHeader>
          <CardContent className="flex-1 p-4 pt-0">
            <div className="flex flex-col gap-2">
              <div className="flex items-center text-sm">
                <Briefcase className="mr-2 size-4 text-muted-foreground" />
                {activeApplications.length > 0 ? (
                  <div className="flex flex-col gap-1">
                    {activeApplications.map((application) => (
                      <div key={application.id}>
                        <span>{application.position.title}</span>
                        {application.position.experienceLevel && (
                          <span className="text-muted-foreground text-xs">
                            {" "}
                            • {application.position.experienceLevel}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <span className="text-muted-foreground">
                    Nessuna posizione
                  </span>
                )}
              </div>
              <div className="flex items-center text-sm">
                <Calendar className="mr-2 size-4 text-muted-foreground" />
                {candidate.createdAt && (
                  <span>
                    Aggiunto il{" "}
                    {formatLongDate(candidate.createdAt)}
                  </span>
                )}
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex justify-between items-center p-4 border-t">
            {furthest ? (
              <ApplicationStageBadge stage={furthest.stage} />
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
            <Link
              href={routes.candidate(candidate.id)}
              className={buttonVariants({
                variant: "outline",
                size: "sm",
              })}
            >
              <Eye className="mr-1 size-4 text-primary" />
              Visualizza
            </Link>
          </CardFooter>
        </Card>
        );
      })}
    </div>
  );
}
