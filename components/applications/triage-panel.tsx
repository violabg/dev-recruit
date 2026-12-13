"use client";

import { CV_AI_HINT, resumeSupport } from "@/lib/utils/file-validation";
import { routes } from "@/lib/routes";
import { useAction } from "@/hooks/use-action";
import { ReasonDialog } from "@/components/applications/reason-dialog";
import { StreamingSummary } from "@/components/applications/triage/streaming-summary";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from "@/components/ui/meter";
import { triageApplicationAction } from "@/lib/actions/applications";
import Link from "next/link";
import { useRouter } from "next/navigation";

type ResumeEvaluation = {
  fitScore: number | null;
  strengths: string[];
  weaknesses: string[];
  evaluation: string | null;
};

export function TriagePanel({
  applicationId,
  positionId,
  positionTitle,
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
  positionTitle: string;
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
  const { run, isPending } = useAction();

  const submitTriage = (input: Parameters<typeof triageApplicationAction>[0]) =>
    run(() => triageApplicationAction(input), {
      success:
        input.outcome === "in_selection"
          ? "Candidatura in selezione"
          : "Candidatura scartata",
      onSuccess: () => router.refresh(),
    });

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

  const fitIndicatorTone =
    fitScore == null
      ? "bg-muted-foreground"
      : fitScore * 10 >= 70
        ? "bg-success"
        : fitScore * 10 >= 40
          ? "bg-warning"
          : "bg-destructive";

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
          <p className="font-semibold">Sintesi AI del CV</p>
          <p className="text-muted-foreground text-xs">Verifica i dati sul CV. Un requisito non documentato può essere approfondito in sessione.</p>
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
                Aspetti da verificare
              </h4>
              <ul className="pl-5 text-sm list-disc">
                {resumeEvaluation.weaknesses.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          )}
          {fitScore != null && (
            <Meter
              value={fitScore}
              min={0}
              max={10}
              format={(value) => `${value}/10`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <MeterLabel className="text-muted-foreground text-xs">
                  Affinità CV
                </MeterLabel>
                <MeterValue className={`font-display font-bold text-lg ${fitTone}`} />
              </div>
              <MeterTrack>
                <MeterIndicator className={fitIndicatorTone} />
              </MeterTrack>
            </Meter>
          )}
        </div>
      ) : resumeHref && !resumeSupport(resumeHref).usable ? (
        <p className="text-sm text-muted-foreground">{CV_AI_HINT}</p>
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
            href={routes.position(positionId, "percorso")}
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
            data-agent-confirm={`Confermi il passaggio in selezione di ${candidate.firstName} ${candidate.lastName} per ${positionTitle}?`}
            onClick={() =>
              submitTriage({ applicationId, outcome: "in_selection" })
            }
          >
            In selezione
          </Button>
        )}
        <ReasonDialog
          title="Scarta la candidatura"
          confirmLabel="Conferma scarto"
          reasons={reasons}
          onConfirm={(values) =>
            submitTriage({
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
