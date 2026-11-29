"use client";

import { DictationButton } from "@/components/sessions/dictation-button";
import { LegalReminder } from "@/components/sessions/legal-reminder";
import { EXERCISE_OUTCOME_LABEL } from "@/components/sessions/session-presentation";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  completeExerciseAttemptEvaluationAction,
  evaluateExerciseAttemptAnswerAction,
} from "@/lib/actions/evaluations";
import { openSessionExerciseAction, startSessionAction } from "@/lib/actions/sessions";
import { saveSessionFeedbackDraftAction } from "@/lib/actions/session-feedback";
import type { SessionLiveView } from "@/lib/data/sessions";
import { errorMessage, unwrap } from "@/lib/utils/action-result";
import { useFeedbackAutosave } from "@/hooks/use-feedback-autosave";
import { Copy, Loader2, Play } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

type DraftItem = {
  id: string;
  text: string;
  checked: boolean;
  note: string | null;
};

/** Live session: own draft, exercise link and the candidate's answers. */
export function SessionLiveMode({
  session,
  isInterviewer,
}: {
  session: SessionLiveView;
  isInterviewer: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [items, setItems] = useState<DraftItem[]>(
    session.myFeedback?.items.map((item) => ({
      id: item.id,
      text: item.text,
      checked: item.checked,
      note: item.note,
    })) ?? [],
  );
  const [notes, setNotes] = useState(session.myFeedback?.notes ?? "");
  const [exerciseUrl, setExerciseUrl] = useState<string | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({});

  const editable =
    isInterviewer &&
    session.myFeedback !== null &&
    session.myFeedback.status === "draft";

  const { status, schedule } = useFeedbackAutosave<{
    items: DraftItem[];
    notes: string;
  }>(async (value) => {
    const result = await saveSessionFeedbackDraftAction({
      sessionId: session.id,
      items: value.items.map((item) => ({
        id: item.id,
        checked: item.checked,
        note: item.note ?? undefined,
      })),
      notes: value.notes,
    });
    if (!result.success) throw new Error(result.error);
  });

  const persist = (nextItems: DraftItem[], nextNotes: string) => {
    setItems(nextItems);
    setNotes(nextNotes);
    schedule({ items: nextItems, notes: nextNotes });
  };

  const start = () => {
    startTransition(async () => {
      try {
        unwrap(await startSessionAction({ sessionId: session.id }));
        router.refresh();
      } catch (error) {
        toast.error(errorMessage(error));
      }
    });
  };

  const openExercise = () => {
    startTransition(async () => {
      try {
        const result = unwrap(await openSessionExerciseAction({ sessionId: session.id }));
        setExerciseUrl(result.url);
        toast.success("Link dell'esercizio pronto");
      } catch (error) {
        toast.error(errorMessage(error));
      }
    });
  };

  const evaluate = (questionId: string) => {
    if (!session.exerciseAttempt) return;
    startTransition(async () => {
      try {
        const result = unwrap(
          await evaluateExerciseAttemptAnswerAction(session.exerciseAttempt!.id, questionId),
        );
        setScores((current) => ({
          ...current,
          [questionId]: result.evaluation.score,
        }));
      } catch (error) {
        toast.error(errorMessage(error));
      }
    });
  };

  const completeEvaluation = () => {
    if (!session.exerciseAttempt) return;
    const questionEvaluations = Object.fromEntries(
      Object.entries(scores).map(([questionId, score]) => [
        questionId,
        { score, strengths: [], weaknesses: [] },
      ]),
    );

    startTransition(async () => {
      try {
        unwrap(
          await completeExerciseAttemptEvaluationAction({
            exerciseAttemptId: session.exerciseAttempt!.id,
            questionEvaluations,
          }),
        );
        router.refresh();
      } catch (error) {
        toast.error(errorMessage(error));
      }
    });
  };

  if (isInterviewer && !session.myFeedback) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          La sessione non è ancora iniziata.
        </p>
        {session.status === "scheduled" && (
          <Button type="button" onClick={start} disabled={isPending}>
            {isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Play className="size-4" />
            )}
            Inizia la sessione
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <LegalReminder />

      {session.exercise && session.status === "in_progress" && (
        <div className="flex flex-col gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={openExercise}
            disabled={isPending}
          >
            Apri esercizio
          </Button>
          {exerciseUrl && (
            <div className="flex items-center gap-2 break-all rounded-md bg-muted px-3 py-2 text-sm">
              <span className="truncate">{exerciseUrl}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  await navigator.clipboard.writeText(exerciseUrl);
                  toast.success("Link copiato");
                }}
              >
                <Copy className="size-4" />
                Copia il link da incollare nella chat
              </Button>
            </div>
          )}
        </div>
      )}

      {editable ? (
        <div className="flex flex-col gap-1">
          <span className="text-muted-foreground text-xs">
            {status === "saving"
              ? "Salvataggio..."
              : status === "error"
                ? "Errore di salvataggio"
                : "Salvato"}
          </span>
        </div>
      ) : null}

      <section className="flex flex-col gap-2">
        <h2 className="font-display font-semibold text-heading">Checklist e note</h2>
        <ul className="flex flex-col gap-2">
          {items.map((item, index) => (
            <li key={item.id} className="flex flex-col gap-2 rounded-lg border p-3">
              <label className="flex items-start gap-2 text-sm">
                <Checkbox
                  checked={item.checked}
                  disabled={!editable}
                  onCheckedChange={(checked) => {
                    const next = items.map((row, rowIndex) =>
                      rowIndex === index
                        ? { ...row, checked: checked === true }
                        : row,
                    );
                    persist(next, notes);
                  }}
                />
                <span>{item.text}</span>
              </label>
              <textarea
                className="min-h-16 w-full rounded-md border bg-background px-3 py-2 text-sm"
                placeholder="Note"
                value={item.note ?? ""}
                disabled={!editable}
                onChange={(event) => {
                  const next = items.map((row, rowIndex) =>
                    rowIndex === index
                      ? { ...row, note: event.target.value }
                      : row,
                  );
                  persist(next, notes);
                }}
              />
              {editable && (
                <DictationButton
                  onText={(text) => {
                    const next = items.map((row, rowIndex) =>
                      rowIndex === index
                        ? {
                            ...row,
                            note: `${row.note ?? ""}${row.note ? " " : ""}${text}`,
                          }
                        : row,
                    );
                    persist(next, notes);
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-display font-semibold text-heading">Note libere</h2>
        <textarea
          className="min-h-24 w-full rounded-md border bg-background px-3 py-2 text-sm"
          value={notes}
          disabled={!editable}
          onChange={(event) => persist(items, event.target.value)}
        />
        {editable && (
          <DictationButton
            onText={(text) => persist(items, `${notes}${notes ? " " : ""}${text}`)}
          />
        )}
      </section>

      {session.myFeedback?.status === "submitted" && (
        <p className="text-sm text-success">Riscontri inviati.</p>
      )}

      {session.exerciseAttempt && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-semibold text-heading">
              Risposte del candidato
            </h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.refresh()}
            >
              Aggiorna risposte
            </Button>
          </div>

          <ul className="flex flex-col gap-3">
            {session.exerciseAttempt.questions.map((question) => {
              const answer = (session.exerciseAttempt!.answers as Record<string, unknown>)?.[
                question.dbId
              ];
              const isMultiple = question.type === "multiple_choice";
              const correct =
                isMultiple && typeof answer === "number"
                  ? answer === question.correctAnswer
                  : null;

              return (
                <li key={question.dbId} className="flex flex-col gap-1 rounded-lg border p-3 text-sm">
                  <span className="font-medium">{question.question}</span>
                  <span className="text-muted-foreground">
                    Risposta:{" "}
                    {answer == null
                      ? "—"
                      : typeof answer === "object" && answer && "code" in answer
                        ? String((answer as { code: unknown }).code)
                        : String(answer)}
                  </span>
                  {correct !== null && (
                    <span className={correct ? "text-success" : "text-destructive"}>
                      {correct ? "Corretta" : "Errata"}
                    </span>
                  )}
                  {!isMultiple && answer != null && (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => evaluate(question.dbId)}
                        disabled={isPending}
                      >
                        Valuta con AI
                      </Button>
                      {scores[question.dbId] !== undefined && (
                        <span className="font-medium">
                          {scores[question.dbId]}/10
                        </span>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          {session.exerciseAttempt.evaluation ? (
            <div className="flex flex-col gap-1 rounded-lg bg-muted p-3 text-sm">
              <span className="font-medium">
                Valutazione complessiva: {session.exerciseAttempt.evaluation.exerciseScore ?? "—"}/100
              </span>
              {session.exerciseAttempt.evaluation.evaluation && (
                <p className="whitespace-pre-wrap">
                  {session.exerciseAttempt.evaluation.evaluation}
                </p>
              )}
            </div>
          ) : (
            Object.keys(scores).length > 0 && (
              <Button type="button" variant="outline" onClick={completeEvaluation}>
                Completa la valutazione
              </Button>
            )
          )}
        </section>
      )}

      {session.otherFeedbacks.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-display font-semibold text-heading">
            Riscontri degli altri intervistatori
          </h2>
          <ul className="flex flex-col gap-2">
            {session.otherFeedbacks.map((feedback, index) => (
              <li key={index} className="rounded-lg border p-3 text-sm">
                <p className="font-medium">{feedback.interviewerName}</p>
                {feedback.exerciseOutcome && (
                  <p>Esito dell&apos;esercizio: {EXERCISE_OUTCOME_LABEL[feedback.exerciseOutcome]}</p>
                )}
                {feedback.notes && <p className="whitespace-pre-wrap">{feedback.notes}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {!isInterviewer && (
        <p className="text-sm text-muted-foreground">
          Stai vedendo la sessione in sola lettura.
        </p>
      )}

      <Link
        href={`/dashboard/sessions/${session.id}/feedback` as never}
        className={buttonVariants({ variant: "outline" })}
      >
        Vai ai riscontri
      </Link>
    </div>
  );
}
