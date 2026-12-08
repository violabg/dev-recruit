"use client";
import {
  ExerciseInstructions,
  ExerciseLeaveWarning,
} from "@/components/recruiting/exercise-intro";
import { ExerciseAttemptCodebase } from "@/components/recruiting/exercise-attempt-codebase";
import { ExerciseAttemptComplete } from "@/components/recruiting/exercise-attempt-complete";
import { ExerciseAttemptQuestion } from "@/components/recruiting/exercise-attempt-question";
import { ExerciseAttemptTimer } from "@/components/recruiting/exercise-attempt-timer";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  completeExerciseAttemptAction,
  startExerciseAttemptAction,
  submitAnswerAction,
} from "@/lib/actions/exercise-attempts";
import { ExerciseAttemptStatus, type SavedQuestion } from "@/lib/schemas";
import { unwrap, errorMessage } from "@/lib/utils/action-result";
import { getRemainingSeconds } from "@/lib/utils/exercise-attempt-utils";
import { splitExerciseQuestions } from "@/lib/utils/question-utils";
import { AlertTriangle, BrainCircuit } from "lucide-react";
import { useCallback, useState, useTransition } from "react";
import { toast } from "sonner";
import { ThemeToggle } from "../theme-toggle";

type StoredAnswer = string | { code: string } | null;

type ExerciseAttemptRecord = {
  token: string;
  status: ExerciseAttemptStatus;
  answers: Record<string, StoredAnswer> | null;
  startedAt: string | null;
  codebaseStartedAt?: string | null;
};

type Candidate = {
  id: string;
  name: string;
  email: string;
};

type ExerciseData = {
  title: string;
  timeLimit: number | null;
  questions: SavedQuestion[];
};

/**
 * Find the index of the first unanswered question
 * Returns 0 if all questions are answered or no questions exist
 */
function findFirstUnansweredQuestionIndex(
  questions: { dbId: string }[],
  answers: Record<string, StoredAnswer> | null
): number {
  if (!answers || questions.length === 0) return 0;

  for (let i = 0; i < questions.length; i++) {
    if (answers[questions[i].dbId] === undefined) {
      return i;
    }
  }
  // All answered, go to last question
  return questions.length - 1;
}

export function ExerciseAttemptClient({
  exerciseAttempt,
  exercise,
  candidate,
}: {
  exerciseAttempt: ExerciseAttemptRecord;
  exercise: ExerciseData;
  candidate: Candidate;
}) {
  const { regularQuestions, codebaseQuestion } = splitExerciseQuestions(
    exercise.questions,
  );
  const isCodebaseOnly =
    regularQuestions.length === 0 && codebaseQuestion !== null;

  // Calculate initial question index - resume to first unanswered question if exercise attempt in progress
  const initialQuestionIndex =
    exerciseAttempt.status === "in_progress"
      ? findFirstUnansweredQuestionIndex(
          regularQuestions,
          exerciseAttempt.answers,
        )
      : 0;

  const [currentQuestionIndex, setCurrentQuestionIndex] =
    useState(initialQuestionIndex);
  const [answers, setAnswers] = useState<Record<string, StoredAnswer>>(
    exerciseAttempt.answers ? { ...exerciseAttempt.answers } : {}
  );
  const [pendingAnswer, setPendingAnswer] = useState<StoredAnswer>(null);
  const [codebaseStartedAt, setCodebaseStartedAt] = useState<string | null>(
    exerciseAttempt.codebaseStartedAt ?? null,
  );
  const handlePendingAnswerChange = useCallback((answer: StoredAnswer) => {
    setPendingAnswer(answer);
  }, []);

  // Calculate remaining time from startedAt if exercise attempt is in progress
  // Note: We compute this during render but defer side effects to useEffect
  const initialTimeRemaining = isCodebaseOnly
    ? null
    : getRemainingSeconds(exerciseAttempt.startedAt, exercise.timeLimit);

  const [timeRemaining, setTimeRemaining] = useState<number | null>(
    initialTimeRemaining
  );
  // Initialize isTimeExpired based on initial remaining time
  const [isTimeExpired, setIsTimeExpired] = useState(
    () => initialTimeRemaining !== null && initialTimeRemaining === 0
  );
  const [isCompleted, setIsCompleted] = useState(
    exerciseAttempt.status === "completed"
  );
  const [isStarted, setIsStarted] = useState(
    exerciseAttempt.status === "in_progress"
  );
  const [isInactive, setIsInactive] = useState(false);
  const [isPending, startTransition] = useTransition();

  const showActionError = useCallback(
    (cause: unknown, fallback: string) => {
      const message = errorMessage(cause, fallback);
      if (message === "L'esercizio non è più attivo") {
        setIsInactive(true);
        return;
      }
      toast.error("Errore", { description: message });
    },
    [],
  );

  // Show dialog on mount if time is already expired and exercise attempt not completed
  const [showTimeExpiredDialog, setShowTimeExpiredDialog] = useState(
    () =>
      initialTimeRemaining !== null &&
      initialTimeRemaining === 0 &&
      exerciseAttempt.status !== "completed"
  );

  const handleTimeExpired = useCallback(() => {
    setShowTimeExpiredDialog(true);
  }, []);

  const handleConfirmTimeExpired = useCallback(() => {
    const currentQuestion = regularQuestions[currentQuestionIndex];
    const answerToSave =
      currentQuestion && pendingAnswer !== null && !answers[currentQuestion.dbId]
        ? pendingAnswer
        : null;

    if (currentQuestion && answerToSave !== null) {
      setAnswers((prev) => ({
        ...prev,
        [currentQuestion.dbId]: answerToSave,
      }));
    }

    startTransition(async () => {
      try {
        if (currentQuestion && answerToSave !== null) {
          // The server accepts a last answer shortly after the limit. If it
          // is refused anyway, the exercise attempt must still be closed.
          await submitAnswerAction(
            exerciseAttempt.token,
            currentQuestion.dbId,
            answerToSave,
          );
        }
        unwrap(await completeExerciseAttemptAction(exerciseAttempt.token));
        setIsCompleted(true);
      } catch (cause) {
        showActionError(cause, "Impossibile completare l'esercizio");
      }
    });
    setIsTimeExpired(true);
    setShowTimeExpiredDialog(false);
  }, [
    regularQuestions,
    currentQuestionIndex,
    pendingAnswer,
    answers,
    exerciseAttempt.token,
    showActionError,
  ]);

  const handleCompleteExerciseAttempt = useCallback(() => {
    startTransition(async () => {
      try {
        unwrap(await completeExerciseAttemptAction(exerciseAttempt.token));
        setIsCompleted(true);
      } catch (cause) {
        showActionError(cause, "Impossibile completare l'esercizio");
      }
    });
  }, [exerciseAttempt.token, showActionError]);

  // Calculate remaining time from startedAt if exercise attempt is in progress
  // Note: We compute this during render but defer side effects to useEffect
  const handleStartExerciseAttempt = () => {
    startTransition(async () => {
      try {
        const result = unwrap(await startExerciseAttemptAction(exerciseAttempt.token));
        setIsStarted(true);
        if (result.codebaseStartedAt) {
          setCodebaseStartedAt(result.codebaseStartedAt);
        }
        // Calculate remaining time from server's startedAt timestamp (Phase 1 only)
        if (!isCodebaseOnly && exercise.timeLimit && result.startedAt) {
          const remaining = getRemainingSeconds(
            result.startedAt,
            exercise.timeLimit
          );
          setTimeRemaining(remaining);
          if (remaining === 0) {
            setIsTimeExpired(true);
          }
        }
      } catch (cause) {
        showActionError(cause, "Impossibile avviare l'esercizio");
      }
    });
  };

  const handleAnswer = (questionId: string, answer: StoredAnswer) => {
    // Optimistically update UI, then submit via transition
    setAnswers((prev) => ({
      ...prev,
      [questionId]: answer,
    }));
    startTransition(async () => {
      try {
        unwrap(await submitAnswerAction(exerciseAttempt.token, questionId, answer));
      } catch (cause) {
        showActionError(cause, "Impossibile salvare la risposta");
      }
    });
  };

  const handleSaveAndNext = () => {
    // Block navigation if time expired
    if (isTimeExpired) {
      toast.error("Tempo scaduto", {
        description: "Il tempo a disposizione è terminato.",
      });
      return;
    }

    const currentQuestion = regularQuestions[currentQuestionIndex];
    if (currentQuestion && pendingAnswer !== null) {
      handleAnswer(currentQuestion.dbId, pendingAnswer);
    }
    if (currentQuestionIndex < regularQuestions.length - 1) {
      setCurrentQuestionIndex((prev) => prev + 1);
    }
  };

  const handleSaveAndComplete = () => {
    const currentQuestion = regularQuestions[currentQuestionIndex];
    if (currentQuestion && pendingAnswer !== null && !answers[currentQuestion.dbId]) {
      // Save the pending answer first, then complete
      setAnswers((prev) => ({
        ...prev,
        [currentQuestion.dbId]: pendingAnswer,
      }));
      startTransition(async () => {
        try {
          unwrap(
            await submitAnswerAction(
              exerciseAttempt.token,
              currentQuestion.dbId,
              pendingAnswer,
            ),
          );
          unwrap(await completeExerciseAttemptAction(exerciseAttempt.token));
          setIsCompleted(true);
        } catch (cause) {
          showActionError(cause, "Impossibile completare l'esercizio");
        }
      });
    } else {
      handleCompleteExerciseAttempt();
    }
  };

  if (isInactive) {
    return (
      <div className="flex flex-col justify-center items-center p-4 min-h-dvh">
        <div className="bg-card shadow-lg p-6 border rounded-lg w-full max-w-md">
          <h1 className="font-bold text-2xl text-center">
            L&apos;esercizio non è più attivo
          </h1>
        </div>
      </div>
    );
  }

  if (isCompleted) {
    if (codebaseQuestion) {
      return (
        <ExerciseAttemptCodebase
          exerciseTitle={exercise.title}
          candidateName={candidate.name}
          question={codebaseQuestion}
          token={exerciseAttempt.token}
          initialCodebaseStartedAt={codebaseStartedAt}
          hasCompletedRegularQuestions={regularQuestions.length > 0}
          onInactive={() => setIsInactive(true)}
        />
      );
    }
    return <ExerciseAttemptComplete />;
  }

  if (isStarted && isCodebaseOnly && codebaseQuestion) {
    return (
      <ExerciseAttemptCodebase
        exerciseTitle={exercise.title}
        candidateName={candidate.name}
        question={codebaseQuestion}
        token={exerciseAttempt.token}
        initialCodebaseStartedAt={codebaseStartedAt}
        hasCompletedRegularQuestions={false}
        onInactive={() => setIsInactive(true)}
      />
    );
  }

  if (!isStarted) {
    return (
      <div className="flex flex-col justify-center items-center p-4 min-h-dvh">
        <Card className="w-full max-w-xl">
          <CardHeader>
            <div className="flex justify-center items-center gap-2 text-primary">
              <BrainCircuit className="w-6 h-6" />
              <h2 className="font-bold text-xl">DevRecruit AI</h2>
            </div>
            <CardTitle className="text-2xl text-center">
              Benvenuto all&apos;esercizio tecnico
            </CardTitle>
            <CardDescription className="text-center">
              Stai per iniziare l&apos;esercizio.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="p-4 border rounded-lg">
              <h3 className="font-medium">Dettagli dell&apos;esercizio</h3>
              <div className="flex flex-col gap-2 mt-2 text-sm">
                <div className="flex justify-between">
                  <span>Titolo:</span>
                  <span className="font-medium">{exercise.title}</span>
                </div>
                {regularQuestions.length > 0 && (
                  <div className="flex justify-between">
                    <span>Numero di domande:</span>
                    <span className="font-medium">{regularQuestions.length}</span>
                  </div>
                )}
                {!isCodebaseOnly && exercise.timeLimit && (
                  <div className="flex justify-between">
                    <span>Limite di tempo domande:</span>
                    <span className="font-medium">{exercise.timeLimit} minuti</span>
                  </div>
                )}
                {codebaseQuestion && (
                  <div className="flex justify-between">
                    <span>Fase pratica (Codebase):</span>
                    <span className="font-medium">
                      {codebaseQuestion.timeLimit
                        ? `${codebaseQuestion.timeLimit} minuti`
                        : isCodebaseOnly
                          ? "Inclusa"
                          : "Al termine delle domande"}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {!isCodebaseOnly ? (
              <>
                <ExerciseInstructions
                  timeLimit={
                    exercise.timeLimit
                      ? `• Hai ${exercise.timeLimit} minuti per completare le domande, dopodiché verranno inviate automaticamente`
                      : undefined
                  }
                />
                <ExerciseLeaveWarning />
              </>
            ) : (
              <div className="p-4 border rounded-lg text-sm">
                <p>
                  Questo esercizio prevede una fase pratica in locale sul tuo
                  computer. Avviandolo potrai accedere al repository o scaricare
                  l&apos;archivio ZIP con le istruzioni.
                </p>
              </div>
            )}
          </CardContent>
          <CardFooter>
            <Button
              className="w-full"
              onClick={handleStartExerciseAttempt}
              disabled={isPending}
            >
              Inizia l&apos;esercizio
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }
  const totalQuestions = regularQuestions.length;
  const totalAnswers = regularQuestions.filter(
    (q) => answers[q.dbId] !== undefined && answers[q.dbId] !== null,
  ).length;
  return (
    <div className="flex flex-col min-h-dvh">
      <header className="top-0 z-10 sticky bg-background border-b">
        <div className="flex justify-between items-center m-auto h-16 container">
          <div className="flex items-center gap-2">
            <BrainCircuit className="w-5 h-5 text-primary" />
            <span className="font-bold">DevRecruit AI</span>
          </div>
          <div className="flex items-center gap-4">
            <ExerciseAttemptTimer
              timeRemaining={timeRemaining}
              isStarted={isStarted}
              isCompleted={isCompleted}
              isTimeExpired={isTimeExpired}
              onTimeExpired={handleTimeExpired}
              totalTimeSeconds={
                exercise.timeLimit ? exercise.timeLimit * 60 : undefined
              }
            />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1 m-auto p-4 md:p-6 container">
        <div className="mx-auto">
          <div className="flex flex-col gap-2 mb-6">
            <h1 className="font-bold text-2xl">{exercise.title}</h1>
            <div className="flex justify-between items-center">
              <div className="text-muted-foreground text-sm">
                Domanda {currentQuestionIndex + 1} di {regularQuestions.length}
              </div>
              <div className="font-medium text-sm">{candidate.name}</div>
            </div>
            <Progress
              value={((currentQuestionIndex + 1) / regularQuestions.length) * 100}
              className="h-2"
            />
          </div>

          {regularQuestions[currentQuestionIndex] && (
            <ExerciseAttemptQuestion
              question={regularQuestions[currentQuestionIndex]}
              questionNumber={currentQuestionIndex + 1}
              onAnswerChange={handlePendingAnswerChange}
              currentAnswer={answers[regularQuestions[currentQuestionIndex].dbId]}
              exerciseAttemptToken={exerciseAttempt.token}
            />
          )}

          <div className="flex justify-between mt-6">
            <Button
              variant="outline"
              onClick={() => setCurrentQuestionIndex(currentQuestionIndex - 1)}
              disabled={currentQuestionIndex === 0}
            >
              Precedente
            </Button>
            {currentQuestionIndex < totalQuestions - 1 ? (
              <Button
                onClick={handleSaveAndNext}
                disabled={
                  pendingAnswer === null &&
                  !answers[regularQuestions[currentQuestionIndex].dbId]
                }
              >
                Successiva
              </Button>
            ) : (
              <Button
                onClick={handleSaveAndComplete}
                disabled={
                  (pendingAnswer === null &&
                    !answers[regularQuestions[currentQuestionIndex].dbId]) ||
                  totalQuestions !==
                    totalAnswers +
                      (pendingAnswer !== null &&
                      !answers[regularQuestions[currentQuestionIndex].dbId]
                        ? 1
                        : 0) ||
                  isPending
                }
              >
                {codebaseQuestion
                  ? "Completa domande e passa alla codebase"
                  : "Completa esercizio"}
              </Button>
            )}
          </div>
        </div>
      </main>

      <AlertDialog
        open={showTimeExpiredDialog}
        onOpenChange={setShowTimeExpiredDialog}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="flex items-center gap-3">
              <div className="flex justify-center items-center bg-warning/10 rounded-full w-10 h-10">
                <AlertTriangle className="w-5 h-5 text-warning" />
              </div>
              <AlertDialogTitle>Tempo scaduto</AlertDialogTitle>
            </div>
            <AlertDialogDescription>
              Il tempo a disposizione per completare l&apos;esercizio è terminato. Vuoi
              salvare le risposte e completare l&apos;esercizio ora?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={handleConfirmTimeExpired}>
              Salva e completa
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
