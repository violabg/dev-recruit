"use client";

import { BrandLockup } from "@/components/brand/spindox";
import { ExerciseAttemptInactive } from "@/components/recruiting/exercise-attempt-inactive";
import {
  ExerciseInstructions,
  ExerciseLeaveWarning,
} from "@/components/recruiting/exercise-intro";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useExerciseErrors } from "@/hooks/use-exercise-errors";
import { startExerciseAttemptAction } from "@/lib/actions/exercise-attempts";
import type { ExerciseAttemptByTokenResult } from "@/lib/data/exercise-attempts";
import { unwrap } from "@/lib/utils/action-result";
import { useTransition } from "react";

type ExerciseAttemptIntroProps = {
  token: string;
  /** What is said of the exercise before the start: never its questions */
  exercise: Omit<ExerciseAttemptByTokenResult["exercise"], "questions">;
};

/**
 * First view of the link. Starting the attempt renders the page again, now
 * with the questions: this view has no state of the exercise of its own.
 */
export function ExerciseAttemptIntro({
  token,
  exercise: { title, timeLimit, questionCount, codebase },
}: ExerciseAttemptIntroProps) {
  const [isPending, startTransition] = useTransition();
  const { isInactive, showError } = useExerciseErrors();
  const isCodebaseOnly = questionCount === 0 && codebase !== null;

  const handleStart = () =>
    startTransition(async () => {
      try {
        unwrap(await startExerciseAttemptAction(token));
      } catch (cause) {
        showError(cause, "Impossibile avviare l'esercizio");
      }
    });

  if (isInactive) return <ExerciseAttemptInactive />;

  return (
    <div className="flex flex-col justify-center items-center p-4 min-h-dvh">
      <Card className="w-full max-w-xl">
        <CardHeader>
          <div className="flex justify-center">
            <BrandLockup />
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
                <span className="font-medium">{title}</span>
              </div>
              {questionCount > 0 && (
                <div className="flex justify-between">
                  <span>Numero di domande:</span>
                  <span className="font-medium">{questionCount}</span>
                </div>
              )}
              {!isCodebaseOnly && timeLimit && (
                <div className="flex justify-between">
                  <span>Limite di tempo domande:</span>
                  <span className="font-medium">{timeLimit} minuti</span>
                </div>
              )}
              {codebase && (
                <div className="flex justify-between">
                  <span>Fase pratica (Codebase):</span>
                  <span className="font-medium">
                    {codebase.timeLimit
                      ? `${codebase.timeLimit} minuti`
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
                  timeLimit
                    ? `• Hai ${timeLimit} minuti per completare le domande, dopodiché verranno inviate automaticamente`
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
          <Button className="w-full" onClick={handleStart} disabled={isPending}>
            Inizia l&apos;esercizio
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
