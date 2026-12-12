import { candidateViewer } from "@/app/dashboard/candidates/access";
import { routes } from "@/lib/routes";
import { ApplicationStageBadge } from "@/components/applications/application-stage-badge";
import { AssignPositionDialog } from "@/components/candidates/assign-position-dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCandidateWithDetails } from "@/lib/data/candidates";
import { getOpenPositionsForSelect } from "@/lib/data/positions";
import { formatDate } from "@/lib/utils/dates";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { personName } from "@/components/people/person-label";
import { getViewerId } from "@/lib/auth-server";

type Props = {
  params: Promise<{ id: string }>;
};

/** The candidate's applications, most recent activity first. */
export async function CandidateApplicationsContent({ params }: Props) {
  await candidateViewer();
  const { id } = await params;
  // The viewer is a request value: "tu" when the viewer is the responsible
  await connection();
  const [candidate, viewerId, openPositions] = await Promise.all([
    getCandidateWithDetails(id),
    getViewerId(),
    getOpenPositionsForSelect(),
  ]);

  if (!candidate) {
    return null;
  }

  const appliedPositionIds = new Set(
    candidate.applications.map((application) => application.position.id),
  );
  const availablePositions = openPositions.filter(
    (position) => !appliedPositionIds.has(position.id),
  );

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>Candidature</CardTitle>
        <AssignPositionDialog
          candidateId={candidate.id}
          positions={availablePositions}
          doNotContact={candidate.doNotContact}
          doNotContactNote={candidate.doNotContactNote}
        />
      </CardHeader>
      <CardContent>
        {candidate.applications.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Nessuna candidatura ancora. Usa &ldquo;Associa a una posizione&rdquo;
            per avviare la selezione su una posizione aperta.
          </p>
        ) : (
          <ul className="flex flex-col -mx-2">
            {candidate.applications.map((application) => {
              const applicationPhases = (application.phases ?? []) as {
                status: string;
                positionPhase: { name: string };
              }[];
              const currentPhase =
                applicationPhases.find(
                  (phase) => phase.status !== "advanced",
                ) ?? applicationPhases[0];

              return (
                <li key={application.id}>
                  <Link
                    href={routes.application(application.id)}
                    className="group flex items-center gap-3 hover:bg-muted/70 focus-visible:bg-muted/70 px-2 py-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">
                        {application.position.title}
                      </p>
                      <p className="text-muted-foreground text-sm">
                        Responsabile:{" "}
                        {personName(application.position.owner, viewerId)} ·{" "}
                        {currentPhase
                          ? `Fase: ${currentPhase.positionPhase.name} · `
                          : ""}
                        Ultimo cambio:{" "}
                        {formatDate(application.stageChangedAt)}
                      </p>
                    </div>
                    <ApplicationStageBadge stage={application.stage} />
                    <ChevronRight className="size-4 text-muted-foreground group-hover:text-foreground transition-colors" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
