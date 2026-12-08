"use client";

import { ReasonDialog } from "@/components/applications/reason-dialog";
import { StreamingSummary } from "@/components/applications/triage/streaming-summary";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { triageApplicationAction } from "@/lib/actions/applications";
import { errorMessage, unwrap } from "@/lib/utils/action-result";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

type ResumeEvaluation = {
  fitScore: number | null;
  strengths: string[];
  weaknesses: string[];
  evaluation: string | null;
};

export function TriagePanel({
  applicationId,
  positionId,
  candidate,
  triage,
  resumeEvaluation,
  reasons,
  current,
  resumeHref,
  doNotContact,
  doNotContactNote,
  ownerName,
  hasPhases,
}: {
  applicationId: string;
  positionId: string;
  candidate: { id: string; firstName: string; lastName: string; email: string };
  triage: {
    reason: string | null;
    note: string | null;
    triagedAt: Date | null;
    triagedByName: string | null;
  };
  resumeEvaluation: ResumeEvaluation | null;
  reasons: { id: string; label: string }[];
  current: boolean;
  resumeHref: string | null;
  doNotContact: boolean;
  doNotContactNote: string | null;
  /** The responsible, or null when the viewer is the responsible */
  ownerName: string | null;
  /** Without phases "In selezione" has nowhere to go: the panel links the path */
  hasPhases: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const run = (input: Parameters<typeof triageApplicationAction>[0]) => {
    startTransition(async () => {
      try {
        unwrap(await triageApplicationAction(input));
        toast.success(
          input.outcome === "in_selection"
            ? "Candidatura in selezione"
            : "Candidatura scartata",
        );
        router.refresh();
      } catch (error) {
        toast.error(errorMessage(error));
      }
    });
  };

  if (!current) {
    return (
      <p className="text-muted-foreground text-sm">
        {triage.reason
          ? `Scartato · ${triage.reason}${triage.note ? ` · ${triage.note}` : ""}`
          : "In selezione"}
        {triage.triagedAt && triage.triagedByName
          ? ` · ${triage.triagedByName}`
          : ""}
      </p>
    );
  }

  const fitScore = resumeEvaluation?.fitScore;
  const fitTone =
    fitScore == null
      ? "text-muted-foreground"
      : fitScore * 10 >= 70
        ? "text-success"
        : fitScore * 10 >= 40
          ? "text-warning"
          : "text-destructive";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-muted-foreground">{candidate.email}</span>
        {resumeHref ? (
          <a
            href={resumeHref}
            target="_blank"
            rel="noreferrer"
            className="text-primary hover:underline"
          >
            Apri il CV
          </a>
        ) : (
          <span className="text-muted-foreground">CV non caricato</span>
        )}
      </div>

      {doNotContact && (
        <p className="bg-warning/10 px-3 py-2 rounded-md text-warning text-sm">
          <Badge className="mr-2 bg-warning/10 text-warning">
            Non ricontattare
          </Badge>
          {doNotContactNote ?? "Il candidato ha chiesto di non essere ricontattato."}
        </p>
      )}

      {resumeEvaluation ? (
        <div className="flex flex-col gap-2 bg-card p-4 border rounded-xl">
          <p className={`font-display font-bold text-lg ${fitTone}`}>
            {fitScore != null ? `${fitScore}/10` : "Sintesi del CV"}
          </p>
          {resumeEvaluation.evaluation && (
            <p className="text-sm whitespace-pre-wrap">
              {resumeEvaluation.evaluation}
            </p>
          )}
          {resumeEvaluation.strengths.length > 0 && (
            <div>
              <h4 className="font-medium text-success text-sm">Punti di forza</h4>
              <ul className="pl-5 text-sm list-disc">
                {resumeEvaluation.strengths.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          )}
          {resumeEvaluation.weaknesses.length > 0 && (
            <div>
              <h4 className="font-medium text-warning text-sm">
                Aree di miglioramento
              </h4>
              <ul className="pl-5 text-sm list-disc">
                {resumeEvaluation.weaknesses.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <StreamingSummary
          candidateId={candidate.id}
          positionId={positionId}
          hasResume={!!resumeHref}
        />
      )}

      {!hasPhases && (
        <p className="bg-warning/10 px-3 py-2 rounded-md text-warning text-sm">
          La posizione non ha ancora fasi: senza un percorso la candidatura
          non può entrare in selezione.{" "}
          <Link
            href={`/dashboard/positions/${positionId}?tab=percorso` as never}
            className="font-medium underline"
          >
            Aggiungi le fasi nel Percorso
          </Link>
        </p>
      )}

      {ownerName ? (
        <p className="text-muted-foreground text-sm">
          Il triage lo decide {ownerName}, responsabile della posizione.
        </p>
      ) : (
      <div className="flex flex-wrap gap-2">
        {hasPhases && (
          <Button
            type="button"
            disabled={isPending}
            onClick={() => run({ applicationId, outcome: "in_selection" })}
          >
            In selezione
          </Button>
        )}
        <ReasonDialog
          title="Scarta la candidatura"
          confirmLabel="Scarta"
          reasons={reasons}
          onConfirm={(values) =>
            run({
              applicationId,
              outcome: "rejected",
              reasonId: values.reasonId,
              note: values.note,
            })
          }
          trigger={<Button type="button" variant="outline">Scarta</Button>}
        />
      </div>
      )}
    </div>
  );
}
