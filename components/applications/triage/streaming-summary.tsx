"use client";

import { Button } from "@/components/ui/button";
import { syncResumeEvaluationAction } from "@/lib/actions/evaluations";
import type { OverallEvaluation } from "@/lib/schemas";
import { errorMessage, unwrap } from "@/lib/utils/action-result";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "@/components/ui/toast";
import { parsePartialEvaluation } from "./streaming-utils";

/**
 * Generates the CV triage summary through the stream route. The summary is an
 * aid for the responsible: it never sets the triage outcome.
 *
 * The stream route cannot expire the page cache (its revalidations would run
 * after the response is sent and be lost), so once the stream ends the panel
 * calls syncResumeEvaluationAction, which reads back the stored summary and
 * expires the caches from a Server Action.
 */
export function StreamingSummary({
  candidateId,
  positionId,
  hasResume,
}: {
  candidateId: string;
  positionId: string;
  hasResume: boolean;
}) {
  const router = useRouter();
  const [streaming, setStreaming] = useState<Partial<OverallEvaluation> | null>(
    null,
  );
  const [done, setDone] = useState(false);
  const [isPending, startTransition] = useTransition();

  const generate = () => {
    if (!hasResume) {
      toast.error("Il candidato non ha un CV");
      return;
    }

    startTransition(async () => {
      setDone(false);
      setStreaming({});
      try {
        const response = await fetch("/api/evaluations/stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ candidateId, positionId }),
        });

        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(body?.error || "Errore durante la generazione");
        }

        const reader = response.body?.getReader();
        if (!reader) throw new Error("No reader available");

        const decoder = new TextDecoder();
        let text = "";

        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          text += decoder.decode(value, { stream: true });
          setStreaming(parsePartialEvaluation(text));
        }

        const { evaluation } = unwrap(
          await syncResumeEvaluationAction({ candidateId, positionId }),
        );
        if (!evaluation) throw new Error("Sintesi non salvata. Riprova.");
        setStreaming({
          evaluation: evaluation.evaluation ?? undefined,
          strengths: evaluation.strengths,
          weaknesses: evaluation.weaknesses,
          fitScore: evaluation.fitScore ?? undefined,
        });
        setDone(true);
        toast.success("Sintesi del CV generata");
        router.refresh();
      } catch (error) {
        setStreaming(null);
        toast.error(errorMessage(error, "Errore durante la generazione"));
      }
    });
  };

  if (!hasResume) {
    return (
      <p className="text-muted-foreground text-sm">
        Il candidato non ha un CV: la sintesi non è disponibile.
      </p>
    );
  }

  if (!streaming) {
    return (
      <Button
        type="button"
        variant="outline"
        onClick={generate}
        disabled={isPending}
      >
        {isPending && <Loader2 className="mr-1 size-4 animate-spin" />}
        Genera sintesi AI del CV
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-3 bg-card p-4 border rounded-xl">
      {!done && (
        <p className="flex items-center gap-2 font-medium text-sm">
          <Loader2 className="size-4 animate-spin" />
          Generazione in corso...
        </p>
      )}
      {streaming.evaluation && (
        <p className="text-sm whitespace-pre-wrap">{streaming.evaluation}</p>
      )}
      {streaming.strengths && streaming.strengths.length > 0 && (
        <div className="flex flex-col gap-1">
          <h4 className="font-medium text-success text-sm">Punti di forza</h4>
          <ul className="pl-5 text-sm list-disc">
            {streaming.strengths.map((strength) => (
              <li key={strength}>{strength}</li>
            ))}
          </ul>
        </div>
      )}
      {streaming.weaknesses && streaming.weaknesses.length > 0 && (
        <div className="flex flex-col gap-1">
          <h4 className="font-medium text-warning text-sm">
            Aspetti da verificare
          </h4>
          <ul className="pl-5 text-sm list-disc">
            {streaming.weaknesses.map((weakness) => (
              <li key={weakness}>{weakness}</li>
            ))}
          </ul>
        </div>
      )}
      {done && streaming.fitScore !== undefined && (
        <p className="text-muted-foreground text-sm">
          Affinità CV: {streaming.fitScore}/10
        </p>
      )}
    </div>
  );
}
