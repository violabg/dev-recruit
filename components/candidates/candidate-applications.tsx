import { ApplicationStageBadge } from "@/components/applications/application-stage-badge";
import type { CandidateWithRelations } from "@/lib/data/candidates";

export function CandidateApplications({
  applications,
}: {
  applications: CandidateWithRelations["applications"];
}) {
  if (!applications.length)
    return <span className="text-muted-foreground">Nessuna posizione</span>;
  return (
    <ul className="flex flex-col gap-2">
      {applications.map(({ id, position, stage }) => (
        <li key={id} className="flex flex-wrap items-center gap-2">
          <span>{position.title}</span>
          {position.experienceLevel && (
            <span className="text-muted-foreground text-xs">
              {position.experienceLevel}
            </span>
          )}
          <ApplicationStageBadge stage={stage} />
        </li>
      ))}
    </ul>
  );
}
