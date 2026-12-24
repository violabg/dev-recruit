"use client";
import {
  useImperativeHandle,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import { cn } from "cn";
import { useRouter } from "next/navigation";
import { AnswerProposal } from "@/components/sessions/answer-proposal";
import { CandidateAnswer } from "@/components/sessions/candidate-answer";
import { SaveStatus } from "@/components/sessions/save-status";
import { ScoringProgress } from "@/components/sessions/scoring-progress";
import { useFeedbackAutosave } from "@/hooks/use-feedback-autosave";
import { useAction } from "@/hooks/use-action";
import { WorkSection } from "@/components/work-section";
import { ChoicePills } from "@/components/ui/choice-pills";
import { Button, buttonVariants } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { SessionLiveView } from "@/lib/data/sessions";
import type { AnswerPoints, AnswerProposals } from "@/lib/schemas/evaluation";
import {
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  GitBranch,
  Loader2,
  Sparkles,
} from "lucide-react";
import { answerLanguage, answerToText } from "@/lib/utils/exercise-answer";
import {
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

/** Saves the current points; false when the save failed */
export type ScoresHandle = { save: () => Promise<boolean> };

/**
 * The exercise's answers with the viewer's own points: each interviewer of
 * the panel scores on their own, saved as they go, and may change the points
 * until they send their feedback.
 */
export function ExerciseEvaluation({
  sessionId,
  attempt,
  ownScores,
  ownProposals,
  editable,
  saveRef,
  children,
}: {
  sessionId: string;
  attempt: ScoringAttempt;
  /** The viewer's points saved in their own feedback */
  ownScores: AnswerPoints | null;
  /** The AI's proposals the viewer asked for */
  ownProposals: AnswerProposals | null;
  /** Lets the page save the points before it leaves or sends the feedback */
  saveRef?: Ref<ScoresHandle>;
  /** The viewer's own feedback is a draft */
  editable: boolean;
  /** Shown under the answers, in the same section */
  children?: ReactNode;
}) {
  const router = useRouter();
  const { run } = useAction();
  const [scores, setScores] = useState<AnswerPoints>(ownScores ?? {});
  const [proposals, setProposals] = useState<AnswerProposals>(
    ownProposals ?? {},
  );
  const [failed, setFailed] = useState<Record<string, string>>({});
  /** The answers the AI is scoring, one after the other */
  const [scoring, setScoring] = useState<{
    current: string;
    done: number;
    total: number;
  } | null>(null);
  const { regularQuestions, codebaseQuestion } = splitExerciseQuestions(
    attempt.questions,
  );

  const canEvaluate = editable && attempt.status === "completed";
  const answers = attempt.answers as Record<string, unknown> | null;
  const answeredQuestions = regularQuestions.filter(
    (q) => answerToText(q, answers?.[q.dbId]) !== null,
  );
  const answered = answeredQuestions.length;

  /** The points of every scored answer: multiple choice always from the right one */
  const resultsOf = (own: typeof scores) => {
    const all: typeof scores = {};
    for (const q of answeredQuestions) {
      if (q.type === "multiple_choice") {
        const choice = resolveMultipleChoiceAnswer(q, answers?.[q.dbId]);
        if (choice?.isCorrect != null) {
          all[q.dbId] = { score: choice.isCorrect ? 10 : 0 };
        }
      } else if (own[q.dbId]) all[q.dbId] = own[q.dbId];
    }
    return all;
  };
  const results = resultsOf(scores);

  const { status, schedule, flush } = useFeedbackAutosave<typeof scores>(
    async (value) => {
      const saved = await saveExerciseScoresAction({ sessionId, scores: value });
      if (!saved.success) throw new Error(saved.error);
    },
  );
  useImperativeHandle(saveRef, () => ({
    save: () => {
      // Also when nothing changed: the automatic points need a save of their own
      if (canEvaluate && Object.keys(results).length > 0) schedule(results);
      return flush();
    },
  }));

  const updateScore = (id: string, score: number) => {
    const next = { ...scores, [id]: { score } };
    setScores(next);
    schedule(resultsOf(next));
  };

  /** Asks the AI for each answer in turn: a result shows as soon as it is ready, a failure stops nothing */
  const evaluate = async (questionIds: string[]) => {
    let ready = 0;
    for (const [done, id] of questionIds.entries()) {
      setScoring({ current: id, done, total: questionIds.length });
      setFailed(({ [id]: _, ...others }) => others);
      await run(() => evaluateExerciseAttemptAnswerAction(attempt.id, id), {
        onSuccess: ({ proposal }) => {
          ready += 1;
          setProposals((all) => ({ ...all, [id]: proposal }));
          // As the server does: the proposal fills the points only where they are missing
          setScores((own) =>
            own[id] ? own : { ...own, [id]: { score: proposal.score } },
          );
        },
        onError: (message) => setFailed((all) => ({ ...all, [id]: message })),
      });
    }
    setScoring(null);
    // The bar is gone: say how the whole round ended
    if (questionIds.length > 1) {
      const message = `Valutazione AI finita: ${ready} di ${questionIds.length} risposte pronte`;
      if (ready === questionIds.length) toast.success(message);
      else toast.warning(message);
    }
  };
  /** What "Valuta tutte con AI" scores: the open and code answers still without points */
  const toEvaluate = answeredQuestions.flatMap((q) =>
    q.type !== "multiple_choice" && !scores[q.dbId] ? [q.dbId] : [],
  );

  const questionTitle = (id: string) => {
    const index = regularQuestions.findIndex((q) => q.dbId === id);
    return `${index + 1}. ${regularQuestions[index]?.question}`;
  };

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
        !editable ? (
          "Risposte in sola lettura."
        ) : canEvaluate && answered > 0 ? (
          "Le risposte a scelta multipla sono automatiche. Per le altre scegli da 0 a 10 punti o fatti proporre un voto dall’AI: resta tuo e lo puoi cambiare."
        ) : attempt.status === "completed" ? (
          "Nessuna risposta da valutare su scala numerica."
        ) : (
          "La valutazione richiede la consegna dell’esercizio."
        )
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-base font-semibold text-heading">
          Risposte
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          {canEvaluate && (toEvaluate.length > 0 || scoring) && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void evaluate(toEvaluate)}
              disabled={scoring !== null}
            >
              {scoring ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Sparkles className="size-3.5" />
              )}
              Valuta tutte con AI
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => router.refresh()}
          >
            Aggiorna risposte
          </Button>
        </div>
      </div>
      {scoring && (
        <ScoringProgress
          done={scoring.done}
          total={scoring.total}
          question={questionTitle(scoring.current)}
        />
      )}

      {canEvaluate && answered > 0 && (
        <p
          className="rounded-lg bg-section-exercises/10 px-3 py-2 font-semibold text-heading"
          aria-live="polite"
        >
          Risposte valutate {covered}/{answered} · Domande senza risposta
          escluse ({regularQuestions.length - answered})
          {ownTotal !== null && ` · I tuoi punti ${ownTotal}/100`}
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

            const score = results[question.dbId]?.score;
            const answeredQuestion = answerToText(question, answer) !== null;
            const proposal = proposals[question.dbId];
            const evaluating = scoring?.current === question.dbId;
            const label = `Punti domanda ${index + 1}: ${question.question}`;
            return (
              <li
                key={question.dbId}
                className={cn(
                  "flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm",
                  evaluating && "border-primary ring-2 ring-primary/30",
                )}
              >
                <span className="font-semibold text-heading">
                  {index + 1}. {question.question}
                </span>
                {answeredQuestion ? (
                  <CandidateAnswer
                    answer={answerText}
                    language={answerLanguage(question)}
                  />
                ) : (
                  <p className="text-muted-foreground">
                    Senza risposta · esclusa dal punteggio
                  </p>
                )}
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
                        {proposal &&
                          score != null &&
                          score !== proposal.score &&
                          ` · l'AI proponeva ${proposal.score}`}
                      </strong>
                      {canEvaluate && !isMultiple && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label={`Valuta con AI · domanda ${index + 1}`}
                          onClick={() => void evaluate([question.dbId])}
                          disabled={scoring !== null}
                        >
                          {evaluating && (
                            <Loader2 className="size-3.5 animate-spin" />
                          )}
                          {evaluating
                            ? "Valutazione in corso"
                            : failed[question.dbId]
                              ? "Riprova"
                              : proposal
                                ? "Rivaluta con AI"
                                : "Valuta con AI"}
                        </Button>
                      )}
                    </div>
                    <ChoicePills
                      label={label}
                      options={points}
                      value={score == null ? null : String(score)}
                      disabled={evaluating}
                      readOnly={isMultiple || !canEvaluate}
                      onChange={(value) =>
                        updateScore(question.dbId, Number(value))
                      }
                    />
                    {failed[question.dbId] && (
                      <p className="text-destructive" role="alert">
                        {failed[question.dbId]}
                      </p>
                    )}
                    {proposal && <AnswerProposal proposal={proposal} />}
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
                  ? "Avviata"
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

      {canEvaluate && answered > 0 && (
        <SaveStatus
          status={status}
          saved="I tuoi punti si salvano da soli."
          onRetry={() => void flush()}
        />
      )}
      {children}
    </WorkSection>
  );
}
