"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/hooks/use-action";
import { WorkSection } from "@/components/work-section";
import { ChoicePills } from "@/components/ui/choice-pills";
import { Button, buttonVariants } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { SessionLiveView } from "@/lib/data/sessions";
import {
  answerEvaluationsSchema,
  type AnswerEvaluations,
} from "@/lib/schemas/evaluation";
import {
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  GitBranch,
} from "lucide-react";
import { answerToText } from "@/lib/utils/exercise-answer";
import type { EvaluationResult } from "@/lib/schemas";
import {
  completeExerciseAttemptEvaluationAction,
  evaluateExerciseAttemptAnswerAction,
  saveExerciseScoresAction,
} from "@/lib/actions/evaluations";
import { formatArchiveSize, isSafeHttpUrl } from "@/lib/utils/codebase-url";
import {
  resolveMultipleChoiceAnswer,
  splitExerciseQuestions,
} from "@/lib/utils/question-utils";

const points = Array.from({ length: 11 }, (_, i) => ({
  value: String(i),
  label: String(i),
}));

export type ScoringAttempt = Omit<
  NonNullable<SessionLiveView["exerciseAttempt"]>,
  "token"
>;

/**
 * The exercise's answers with the viewer's own points: each interviewer of
 * the panel scores on their own and may change the points until they send
 * their feedback. The final evaluation is one per session.
 */
export function ExerciseEvaluation({
  sessionId,
  attempt,
  ownScores,
  editable,
  onDirtyChange,
}: {
  sessionId: string;
  attempt: ScoringAttempt;
  /** The viewer's points saved in their own feedback */
  ownScores: AnswerEvaluations | null;
  onDirtyChange?: (dirty: boolean) => void;
  /** The viewer's own feedback is a draft */
  editable: boolean;
}) {
  const router = useRouter();
  const { run, isPending } = useAction();
  const [scores, setScores] = useState<Record<string, EvaluationResult>>(() =>
    Object.fromEntries(
      Object.entries(ownScores ?? {}).map(([id, value]) => [
        id,
        { ...value, evaluation: "" },
      ]),
    ),
  );
  const stored = answerEvaluationsSchema.safeParse(
    attempt.evaluation?.answerEvaluations,
  ).data;
  const updateScore = (id: string, value: EvaluationResult) => {
    onDirtyChange?.(true);
    setScores((current) => ({ ...current, [id]: value }));
  };

  const evaluate = (questionId: string) => {
    run(() => evaluateExerciseAttemptAnswerAction(attempt.id, questionId), {
      onSuccess: ({ evaluation }) => updateScore(questionId, evaluation),
    });
  };

  const completeEvaluation = (questionEvaluations: typeof scores) => {
    run(
      () =>
        completeExerciseAttemptEvaluationAction({
          exerciseAttemptId: attempt.id,
          questionEvaluations,
        }),
      {
        onSuccess: () => {
          onDirtyChange?.(false);
          router.refresh();
        },
      },
    );
  };

  const saveScores = (questionEvaluations: typeof scores) => {
    run(
      () =>
        saveExerciseScoresAction({
          sessionId,
          scores: Object.fromEntries(
            Object.entries(questionEvaluations).map(([id, value]) => [
              id,
              {
                score: value.score,
                strengths: value.strengths,
                weaknesses: value.weaknesses,
              },
            ]),
          ),
        }),
      {
        success: "I tuoi punti sono salvati",
        onSuccess: () => {
          onDirtyChange?.(false);
          router.refresh();
        },
      },
    );
  };

  const { regularQuestions, codebaseQuestion } = splitExerciseQuestions(
    attempt.questions,
  );

  const canEvaluate = editable && attempt.status === "completed";
  const canComplete = canEvaluate && !attempt.evaluation;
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
        results[q.dbId] = {
          score: choice.isCorrect ? 10 : 0,
          evaluation: choice.isCorrect ? "Corretta" : "Errata",
          strengths: [],
          weaknesses: [],
        };
      }
    } else if (scores[q.dbId]) results[q.dbId] = scores[q.dbId];
  }
  const covered = Object.keys(results).length;
  const ownTotal =
    answered > 0 && covered === answered
      ? Math.round(
          (Object.values(results).reduce((sum, item) => sum + item.score, 0) /
            (answered * 10)) *
            100,
        )
      : null;
  return (
    <WorkSection
      title="Punteggio esercizio"
      tone="exercise"
      description={
        attempt.evaluation && !canEvaluate ? (
          <strong className="text-heading">
            Totale · {attempt.evaluation.exerciseScore ?? "—"}/100
          </strong>
        ) : !editable ? (
          "Risposte in sola lettura."
        ) : canEvaluate && answered > 0 ? (
          "Le risposte a scelta multipla sono automatiche. Per le altre scegli da 0 a 10 punti o usa «Valuta con AI»."
        ) : attempt.status === "completed" ? (
          "Nessuna risposta da valutare su scala numerica."
        ) : (
          "La valutazione richiede la consegna dell’esercizio."
        )
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-base font-semibold text-heading">
          Risposte del candidato
        </h3>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => router.refresh()}
        >
          Aggiorna risposte
        </Button>
      </div>

      {canEvaluate && answered > 0 && (
        <p
          className="rounded-lg bg-section-exercises/10 px-3 py-2 font-semibold text-heading"
          aria-live="polite"
        >
          Risposte valutate {covered}/{answered} · Domande senza risposta
          escluse ({regularQuestions.length - answered})
          {ownTotal !== null && ` · I tuoi punti ${ownTotal}/100`}
          {attempt.evaluation &&
            ` · Valutazione finale ${attempt.evaluation.exerciseScore ?? "—"}/100`}
        </p>
      )}
      {regularQuestions.length > 0 && (
        <ul className="flex flex-col gap-3">
          {regularQuestions.map((question, index) => {
            const answer = answers?.[question.dbId];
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

            const result = results[question.dbId];
            const score =
              attempt.evaluation && !canEvaluate
                ? (stored?.[question.dbId]?.score ??
                  (isMultiple ? result?.score : undefined))
                : result?.score;
            const answeredQuestion = answerToText(question, answer) !== null;
            const label = `Punti domanda ${index + 1}: ${question.question}`;
            return (
              <li
                key={question.dbId}
                className="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm"
              >
                <span className="font-semibold text-heading">
                  {index + 1}. {question.question}
                </span>
                <span className="whitespace-pre-wrap text-muted-foreground">
                  {answeredQuestion
                    ? `Risposta: ${answerText}`
                    : "Senza risposta · esclusa dal punteggio"}
                </span>
                {correct !== null && (
                  <span
                    className={correct ? "text-success" : "text-destructive"}
                  >
                    {correct ? "Corretta" : "Errata"}
                  </span>
                )}
                {answeredQuestion && (canEvaluate || score != null) && (
                  <div className="mt-2 grid gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong>
                        {score == null ? "Da valutare" : `${score}/10`}
                        {isMultiple && " · Automatico"}
                      </strong>
                      {canEvaluate && !isMultiple && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label={`Valuta con AI · domanda ${index + 1}`}
                          onClick={() => evaluate(question.dbId)}
                          disabled={isPending}
                        >
                          Valuta con AI
                        </Button>
                      )}
                    </div>
                    <ChoicePills
                      label={label}
                      options={points}
                      value={score == null ? null : String(score)}
                      disabled={isPending}
                      readOnly={isMultiple || !canEvaluate}
                      onChange={(value) =>
                        updateScore(question.dbId, {
                          ...(result ?? {
                            evaluation: "Valutazione manuale",
                            strengths: [],
                            weaknesses: [],
                          }),
                          score: Number(value),
                        })
                      }
                    />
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
                {attempt.codebaseStartedAt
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
                  try {
                    await navigator.clipboard.writeText(
                      `git clone ${codebaseQuestion.repositoryUrl}`,
                    );
                    toast.success("Comando git clone copiato");
                  } catch {
                    toast.error("Impossibile copiare negli appunti");
                  }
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

      {attempt.evaluation?.evaluation && (
        <p className="whitespace-pre-wrap rounded-lg bg-muted p-3">
          {attempt.evaluation.evaluation}
        </p>
      )}
      {canEvaluate && answered > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <p className="w-full text-muted-foreground">
            I tuoi punti si salvano con «Salva i miei punti» e restano
            modificabili fino all&apos;invio del tuo riscontro. La valutazione
            finale è una per la sessione.
          </p>
          <Button
            type="button"
            disabled={isPending || covered === 0}
            onClick={() => saveScores(results)}
          >
            Salva i miei punti
          </Button>
          {canComplete && (
            <Button
              type="button"
              variant="outline"
              disabled={isPending || covered !== answered}
              data-agent-confirm="Completare la valutazione e salvare i punteggi definitivi?"
              onClick={() => completeEvaluation(results)}
            >
              Completa la valutazione
            </Button>
          )}
        </div>
      )}
    </WorkSection>
  );
}
