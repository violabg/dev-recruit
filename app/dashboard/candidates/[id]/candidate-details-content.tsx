import { candidateViewer } from "@/app/dashboard/candidates/access";
import { formatLongDate } from "@/lib/utils/dates";
import { Fact, FactStrip } from "@/components/detail-blocks";
import { getCandidateWithDetails } from "@/lib/data/candidates";
import { Cake, ExternalLink, FileText, Mail, PhoneOff } from "lucide-react";

type Props = {
  params: Promise<{ id: string }>;
};

export async function CandidateDetailsContent({ params }: Props) {
  await candidateViewer();
  const { id } = await params;
  const candidate = await getCandidateWithDetails(id);

  if (!candidate) {
    return null;
  }

  return (
    <FactStrip>
      <Fact icon={Mail} label="Email">
        <span className="break-all">{candidate.email}</span>
      </Fact>
      <Fact icon={Cake} label="Data di nascita">
        {candidate.dateOfBirth
          ? formatLongDate(candidate.dateOfBirth)
          : "—"}
      </Fact>
      <Fact icon={FileText} label="Curriculum">
        {candidate.resumeUrl ? (
          <a
            href={candidate.resumeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-primary hover:underline"
          >
            Visualizza
            <ExternalLink className="size-3" />
          </a>
        ) : (
          <span className="font-normal text-warning">Non caricato</span>
        )}
      </Fact>
      <Fact icon={PhoneOff} label="Ricontattabile">
        {candidate.doNotContact ? (
          <span className="text-destructive">No</span>
        ) : (
          "Sì"
        )}
        {candidate.doNotContact && candidate.doNotContactNote && (
          <span className="block font-normal text-muted-foreground text-xs">
            {candidate.doNotContactNote}
          </span>
        )}
      </Fact>
    </FactStrip>
  );
}
