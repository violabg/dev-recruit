"use client";

import { answerToText } from "@/lib/utils/exercise-answer";
import type { EvaluationResult } from "@/lib/schemas";
import { routes } from "@/lib/routes";
import { useAction } from "@/hooks/use-action";
import { CompleteSessionButton } from "@/components/sessions/complete-session-button";
import { DictationButton } from "@/components/sessions/dictation-button";
import { LegalReminder } from "@/components/sessions/legal-reminder";
import {
  EXERCISE_OUTCOME_LABEL,
  SESSION_ITEM_GROUPS,
  groupSessionItems,
  phaseQuestionsLabel,
  sessionQuestionsLabel,
  type SessionItemKind,
  type SessionItemSource,
} from "@/lib/presentation/session";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  completeExerciseAttemptEvaluationAction,
  evaluateExerciseAttemptAnswerAction,
} from "@/lib/actions/evaluations";
import { openSessionExerciseAction, startSessionAction } from "@/lib/actions/sessions";
import { saveSessionFeedbackDraftAction } from "@/lib/actions/session-feedback";
import type { SessionLiveView } from "@/lib/data/sessions";
import { formatArchiveSize, isSafeHttpUrl } from "@/lib/utils/codebase-url";
import {
  resolveMultipleChoiceAnswer,
  splitExerciseQuestions,
} from "@/lib/utils/question-utils";
import { useFeedbackAutosave } from "@/hooks/use-feedback-autosave";
import {
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  GitBranch,
  Loader2,
  Play,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "@/components/ui/toast";

type DraftItem = {
  id: string;
  text: string;
  checked: boolean;
  note: string | null;
  source: SessionItemSource;
  kind: SessionItemKind;
};

type DraftItemChange = Partial<Pick<DraftItem, "checked" | "note">>;

/** One item of the start snapshot: checkbox, note and dictation. */
function ItemRow({
  item,
  editable,
  onChange,
}: {
  item: DraftItem;
  editable: boolean;
  onChange: (change: DraftItemChange) => void;
}) {
  return (
    <li className="flex flex-col gap-2 rounded-lg border p-3">
      <label className="flex items-start gap-2 text-sm">
        <Checkbox
          aria-label={item.text}
          checked={item.checked}
          disabled={!editable}
          onCheckedChange={(checked) => onChange({ checked: checked === true })}
        />
        <span>{item.text}</span>
      </label>
      <Textarea
        aria-label={`Nota: ${item.text}`}
        className="min-h-16"
        placeholder="Note"
        value={item.note ?? ""}
        disabled={!editable}
        onChange={(event) => onChange({ note: event.target.value })}
      />
      {editable && (
        <DictationButton
          onText={(text) =>
            onChange({
              note: `${item.note ?? ""}${item.note ? " " : ""}${text}`,
            })
          }
        />
      )}
    </li>
  );
}

/** Live session: own draft, exercise link and the candidate's answers. */
export function SessionLiveMode({
  session,
  isInterviewer,
}: {
  session: SessionLiveView;
  isInterviewer: boolean;
}) {
  const router = useRouter();
  const { run, isPending } = useAction();
  const [items, setItems] = useState<DraftItem[]>(
    session.myFeedback?.items.map((item) => ({
      id: item.id,
      text: item.text,
      checked: item.checked,
      note: item.note,
      source: item.source,
      kind: item.kind,
    })) ?? [],
  );
  const [notes, setNotes] = useState(session.myFeedback?.notes ?? "");
  const [exerciseUrl, setExerciseUrl] = useState<string | null>(null);
  const [scores, setScores] = useState<Record<string, Pick<EvaluationResult, "score" | "strengths" | "weaknesses">>>({});
  const activeExercisePath =
    exerciseUrl ??
    (session.exerciseAttempt?.token
      ? `/recruiting/${session.exerciseAttempt.token}`
      : null);

  const editable =
    isInterviewer &&
    session.myFeedback !== null &&
    session.myFeedback.status === "draft";

  const { status, schedule, flush } = useFeedbackAutosave<{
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

  const updateItem = (id: string, change: DraftItemChange) => {
    persist(
      items.map((row) => (row.id === id ? { ...row, ...change } : row)),
      notes,
    );
  };

  const groups = groupSessionItems(items);
  const renderRows = (rows: DraftItem[]) => (
    <ul className="flex flex-col gap-2">
      {rows.map((item) => (
        <ItemRow
          key={item.id}
          item={item}
          editable={editable}
          onChange={(change) => updateItem(item.id, change)}
        />
      ))}
    </ul>
  );

  const start = () => {
    run(() => startSessionAction({ sessionId: session.id }), {
      onSuccess: () => router.refresh(),
    });
  };

  const openExercise = () => {
    run(() => openSessionExerciseAction({ sessionId: session.id }), {
      success: "Link dell'esercizio pronto",
      onSuccess: ({ url }) => setExerciseUrl(url),
    });
  };

  const evaluate = (questionId: string) => {
    const attempt = session.exerciseAttempt;
    if (!attempt) return;
    run(() => evaluateExerciseAttemptAnswerAction(attempt.id, questionId), {
      onSuccess: ({ evaluation }) =>
        setScores((current) => ({
          ...current,
          [questionId]: evaluation,
        })),
    });
  };

  const completeEvaluation = (questionEvaluations: typeof scores) => {
    const attempt = session.exerciseAttempt;
    if (!attempt) return;
    run(
      () =>
        completeExerciseAttemptEvaluationAction({
          exerciseAttemptId: attempt.id,
          questionEvaluations,
        }),
      { onSuccess: () => router.refresh() },
    );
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
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="font-semibold text-sm">
                Esercizio della fase: {session.exercise.title}
              </span>
              <span className="text-muted-foreground text-xs">
                Genera un link temporaneo valido solo per questa sessione, da
                incollare nella chat della call con il candidato.
              </span>
            </div>
            {!activeExercisePath && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={openExercise}
                disabled={isPending}
              >
                Apri esercizio
              </Button>
            )}
          </div>
          {activeExercisePath && (
            <div className="flex flex-wrap items-center gap-2 break-all rounded-md bg-muted px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate font-mono text-xs">
                {activeExercisePath}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  const fullUrl = activeExercisePath.startsWith("http")
                    ? activeExercisePath
                    : `${window.location.origin}${activeExercisePath}`;
                  await navigator.clipboard.writeText(fullUrl);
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
        <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground text-xs">
          <span>
            Le note prese qui vengono salvate in bozza e te le ritrovi già
            pronte in Riscontri.
          </span>
          <span role="status">
            {status === "saving"
              ? "Salvataggio..."
              : status === "error"
                ? "Errore di salvataggio"
                : "Salvato"}
            {status === "error" && (
              <Button type="button" size="sm" variant="outline" onClick={() => void flush()}>
                Riprova
              </Button>
            )}
          </span>
        </div>
      ) : null}

      {groups.checklist.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-display font-semibold text-heading">
            {SESSION_ITEM_GROUPS.checklist}
          </h2>
          {renderRows(groups.checklist)}
        </section>
      )}

      {(groups.phaseQuestions.length > 0 ||
        groups.sessionQuestions.length > 0) && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display font-semibold text-heading">
            {SESSION_ITEM_GROUPS.questions}
          </h2>
          {groups.phaseQuestions.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="font-semibold text-sm">
                {phaseQuestionsLabel(session.phase.name)}
              </h3>
              {renderRows(groups.phaseQuestions)}
            </div>
          )}
          {groups.sessionQuestions.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="font-semibold text-sm">
                {sessionQuestionsLabel(session.candidate.firstName)}
              </h3>
              {renderRows(groups.sessionQuestions)}
            </div>
          )}
        </section>
      )}

      {(isInterviewer || notes.trim().length > 0) && (
        <section className="flex flex-col gap-2">
          <h2 className="font-display font-semibold text-heading">Note libere</h2>
          <Textarea
            aria-label="Note libere"
            className="min-h-24"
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
      )}

      {session.myFeedback?.status === "submitted" && (
        <p className="text-sm text-success">Riscontri inviati.</p>
      )}

      {session.exerciseAttempt && (() => {
        const { regularQuestions, codebaseQuestion } = splitExerciseQuestions(
          session.exerciseAttempt.questions,
        );

        const attempt = session.exerciseAttempt;
        const canEvaluate = editable && attempt.status === "completed" && !attempt.evaluation;
        const answers = attempt.answers as Record<string, unknown> | null;
        const results: typeof scores = {};
        let answered = 0;
        for (const q of regularQuestions) {
          const raw = answers?.[q.dbId];
          if (answerToText(q, raw) === null) continue;
          answered++;
          if (q.type === "multiple_choice") {
            const choice = resolveMultipleChoiceAnswer(q, raw);
            if (choice?.isCorrect != null) {
              results[q.dbId] = { score: choice.isCorrect ? 10 : 0, strengths: [], weaknesses: [] };
            }
          } else if (scores[q.dbId]) results[q.dbId] = scores[q.dbId];
        }
        const covered = Object.keys(results).length;
        return (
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

            {regularQuestions.length > 0 && (
              <ul className="flex flex-col gap-3">
                {regularQuestions.map((question) => {
                  const answer = (
                    session.exerciseAttempt!.answers as Record<string, unknown>
                  )?.[question.dbId];
                  const isMultiple = question.type === "multiple_choice";
                  const resolved = isMultiple
                    ? resolveMultipleChoiceAnswer(question, answer)
                    : null;
                  const correct = resolved?.isCorrect ?? null;
                  const answerText =
                    answer == null
                      ? "—"
                      : resolved
                        ? resolved.optionText
                        : typeof answer === "object" && answer && "code" in answer
                          ? String((answer as { code: unknown }).code)
                          : String(answer);

                  return (
                    <li
                      key={question.dbId}
                      className="flex flex-col gap-1 rounded-lg border p-3 text-sm"
                    >
                      <span className="font-medium">{question.question}</span>
                      <span className="text-muted-foreground">
                        Risposta: {answerText}
                      </span>
                      {correct !== null && (
                        <span
                          className={
                            correct ? "text-success" : "text-destructive"
                          }
                        >
                          {correct ? "Corretta" : "Errata"}
                        </span>
                      )}
                      {canEvaluate && !isMultiple && answerToText(question, answer) !== null && (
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
                              {scores[question.dbId].score}/10
                            </span>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {codebaseQuestion && (
              <div className="flex flex-col gap-2 rounded-lg border bg-muted/20 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">
                    Fase pratica (Codebase): {codebaseQuestion.question}
                  </span>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {codebaseQuestion.timeLimit ? (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3.5" />
                        {codebaseQuestion.timeLimit} min
                      </span>
                    ) : null}
                    <span>
                      {session.exerciseAttempt.codebaseStartedAt
                        ? "Avviata dal candidato"
                        : "Non ancora avviata"}
                    </span>
                  </div>
                </div>

                {codebaseQuestion.repositoryUrl && (
                  <div className="flex flex-wrap items-center gap-2">
                    <GitBranch className="size-4 text-primary shrink-0" />
                    <code className="font-mono text-xs break-all">
                      git clone {codebaseQuestion.repositoryUrl}
                    </code>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        await navigator.clipboard.writeText(
                          `git clone ${codebaseQuestion.repositoryUrl}`,
                        );
                        toast.success("Comando git clone copiato");
                      }}
                    >
                      <Copy className="size-3.5" />
                      Copia
                    </Button>
                    {isSafeHttpUrl(codebaseQuestion.repositoryUrl) && (
                      <a
                        href={codebaseQuestion.repositoryUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={buttonVariants({
                          variant: "outline",
                          size: "sm",
                        })}
                      >
                        <ExternalLink className="size-3.5" />
                        Apri
                      </a>
                    )}
                  </div>
                )}

                {codebaseQuestion.archiveUrl &&
                  isSafeHttpUrl(codebaseQuestion.archiveUrl) && (
                    <div className="flex flex-wrap items-center gap-2">
                      <FileArchive className="size-4 text-primary shrink-0" />
                      <span>
                        {codebaseQuestion.archiveName || "Archivio ZIP"}
                        {formatArchiveSize(codebaseQuestion.archiveSize)
                          ? ` (${formatArchiveSize(codebaseQuestion.archiveSize)})`
                          : ""}
                      </span>
                      <a
                        href={codebaseQuestion.archiveUrl}
                        download={codebaseQuestion.archiveName || true}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={buttonVariants({
                          variant: "outline",
                          size: "sm",
                        })}
                      >
                        <Download className="size-3.5" />
                        Scarica ZIP
                      </a>
                    </div>
                  )}

                <p className="text-muted-foreground text-xs">
                  Valutazione manuale: registra l&apos;esito nei riscontri.
                </p>
              </div>
            )}

            {session.exerciseAttempt.evaluation ? (
              <div className="flex flex-col gap-1 rounded-lg bg-muted p-3 text-sm">
                <span className="font-medium">
                  Valutazione complessiva:{" "}
                  {session.exerciseAttempt.evaluation.exerciseScore ?? "—"}/100
                </span>
                {session.exerciseAttempt.evaluation.evaluation && (
                  <p className="whitespace-pre-wrap">
                    {session.exerciseAttempt.evaluation.evaluation}
                  </p>
                )}
              </div>
            ) : (
              canEvaluate && answered > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm">Risposte valutate {covered}/{answered} · Domande senza risposta escluse ({regularQuestions.length - answered})</span>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending || covered !== answered}
                  onClick={() => completeEvaluation(results)}
                >
                  Completa la valutazione
                </Button>
                </div>
              )
            )}
          </section>
        );
      })()}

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

      <div className="flex flex-wrap items-center gap-2">
        {isInterviewer && session.status === "in_progress" && (
          <CompleteSessionButton
            sessionId={session.id}
            variant="default"
            beforeComplete={flush}
            onSuccess={() => router.push(routes.sessionFeedback(session.id))}
          />
        )}
        <Button
          type="button"
          variant={session.status === "completed" && editable ? "default" : "outline"}
          onClick={async () => {
            if (await flush()) router.push(routes.sessionFeedback(session.id));
          }}
        >
          Vai ai riscontri
        </Button>
      </div>
    </div>
  );
}
