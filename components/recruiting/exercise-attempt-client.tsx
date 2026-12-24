"use client";
import { BrandLockup } from "@/components/brand/spindox";
import { ExerciseAttemptCodebase } from "@/components/recruiting/exercise-attempt-codebase";
import { ExerciseAttemptCodebaseIntro } from "@/components/recruiting/exercise-attempt-codebase-intro";
import { ExerciseAttemptComplete } from "@/components/recruiting/exercise-attempt-complete";
import { ExerciseAttemptInactive } from "@/components/recruiting/exercise-attempt-inactive";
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
import { Progress } from "@/components/ui/progress";
import { useExerciseErrors } from "@/hooks/use-exercise-errors";
import {
  completeExerciseAttemptAction,
  submitAnswerAction,
} from "@/lib/actions/exercise-attempts";
import type { CandidateQuestion } from "@/lib/data/exercise-attempts";
import type { ExerciseAttemptStatus } from "@/lib/schemas";
import { unwrap } from "@/lib/utils/action-result";
import { getRemainingSeconds } from "@/lib/utils/exercise-attempt-utils";
import { splitExerciseQuestions } from "@/lib/utils/question-utils";
import { AlertTriangle } from "lucide-react";
import { useState, useTransition } from "react";
import { useExerciseAnswers, type ExerciseAnswers } from "@/hooks/use-exercise-answers";
import { toast } from "@/components/ui/toast";
import { ThemeToggle } from "../theme-toggle";

type ExerciseAttemptRecord = {
  token: string;
  status: ExerciseAttemptStatus;
  answers: ExerciseAnswers | null;
  startedAt: string | null;
  codebaseStartedAt: string | null;
};

type ExerciseData = {
  title: string;
  timeLimit: number | null;
  questions: CandidateQuestion[];
};

/** The exercise once started: its questions, then the codebase step when it has one */
export function ExerciseAttemptClient({
  exerciseAttempt,
  exercise,
  candidateName,
}: {
  exerciseAttempt: ExerciseAttemptRecord;
  exercise: ExerciseData;
  candidateName: string;
}) {
  const { regularQuestions, codebaseQuestion } = splitExerciseQuestions(
    exercise.questions,
  );
  const isCodebaseOnly =
    regularQuestions.length === 0 && codebaseQuestion !== null;

  // Seconds left when the page opens; the timer counts down from here
  const [timeRemaining] = useState(() =>
    isCodebaseOnly
      ? null
      : getRemainingSeconds(exerciseAttempt.startedAt, exercise.timeLimit),
  );
  const [isTimeExpired, setIsTimeExpired] = useState(timeRemaining === 0);
  const [isCompleted, setIsCompleted] = useState(
    exerciseAttempt.status === "completed"
  );
  const { isInactive, showError } = useExerciseErrors();
  const [isPending, startTransition] = useTransition();

  // Show dialog on mount if time is already expired and exercise attempt not completed
  const [showTimeExpiredDialog, setShowTimeExpiredDialog] = useState(
    timeRemaining === 0 && exerciseAttempt.status !== "completed"
  );

  const handleTimeExpired = () => setShowTimeExpiredDialog(true);

  const run = (work: () => Promise<void>, failure: string) =>
    startTransition(async () => {
      try {
        await work();
      } catch (cause) {
        showError(cause, failure);
      }
    });

  const exerciseAnswers = useExerciseAnswers({
    questionIds: regularQuestions.map((question) => question.dbId),
    saved: exerciseAttempt.answers,
    resume: exerciseAttempt.status === "in_progress",
    submit: async (questionId, answer) => {
      unwrap(await submitAnswerAction(exerciseAttempt.token, questionId, answer));
    },
    complete: async () => {
      unwrap(await completeExerciseAttemptAction(exerciseAttempt.token));
      setIsCompleted(true);
    },
    run,
  });
  const currentQuestionIndex = exerciseAnswers.index;

  const handleConfirmTimeExpired = () => {
    exerciseAnswers.finishOnTime();
    setIsTimeExpired(true);
    setShowTimeExpiredDialog(false);
  };

  const handleSaveAndNext = () => {
    // Block navigation if time expired
    if (isTimeExpired) {
      toast.error("Tempo scaduto", {
        description: "Il tempo a disposizione è terminato.",
      });
      return;
    }
    exerciseAnswers.next();
  };

  if (isInactive) return <ExerciseAttemptInactive />;

  if (codebaseQuestion && (isCompleted || isCodebaseOnly)) {
    return codebaseQuestion.material ? (
      <ExerciseAttemptCodebase
        exerciseTitle={exercise.title}
        candidateName={candidateName}
        question={codebaseQuestion}
        material={codebaseQuestion.material}
        startedAt={exerciseAttempt.codebaseStartedAt}
      />
    ) : (
      <ExerciseAttemptCodebaseIntro
        exerciseTitle={exercise.title}
        question={codebaseQuestion}
        token={exerciseAttempt.token}
        hasCompletedRegularQuestions={!isCodebaseOnly}
        onError={showError}
      />
    );
  }

  if (isCompleted) return <ExerciseAttemptComplete />;

  const currentQuestion = regularQuestions[currentQuestionIndex];
  return (
    <div className="flex flex-col min-h-dvh">
      <header className="top-0 z-10 sticky bg-background border-b">
        <div className="flex justify-between items-center m-auto h-16 container">
          <BrandLockup />
          <div className="flex items-center gap-4">
            <ExerciseAttemptTimer
              timeRemaining={timeRemaining}
              isStarted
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
              <div className="font-medium text-sm">{candidateName}</div>
            </div>
            <Progress
              aria-label="Avanzamento esercizio"
              value={((currentQuestionIndex + 1) / regularQuestions.length) * 100}
              className="h-2"
            />
          </div>

          {currentQuestion && (
            <ExerciseAttemptQuestion
              question={currentQuestion}
              questionNumber={currentQuestionIndex + 1}
              onAnswerChange={exerciseAnswers.setOnScreen}
              currentAnswer={exerciseAnswers.answers[currentQuestion.dbId]}
              exerciseAttemptToken={exerciseAttempt.token}
            />
          )}

          <div className="flex justify-between mt-6">
            <Button
              variant="outline"
              onClick={exerciseAnswers.previous}
              disabled={currentQuestionIndex === 0}
            >
              Precedente
            </Button>
            {currentQuestionIndex < regularQuestions.length - 1 ? (
              <Button
                onClick={handleSaveAndNext}
                disabled={!exerciseAnswers.canGoNext}
              >
                Successiva
              </Button>
            ) : (
              <Button
                onClick={exerciseAnswers.finish}
                disabled={!exerciseAnswers.canComplete || isPending}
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
