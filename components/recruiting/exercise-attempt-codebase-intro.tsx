"use client";

import { BrandLockup } from "@/components/brand/spindox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { startCodebaseStepAction } from "@/lib/actions/exercise-attempts";
import type { CandidateQuestion } from "@/lib/data/exercise-attempts";
import { unwrap } from "@/lib/utils/action-result";
import { CheckCircle, Clock, FileArchive, GitBranch, Play } from "lucide-react";
import { useTransition } from "react";

type ExerciseAttemptCodebaseIntroProps = {
  exerciseTitle: string;
  question: CandidateQuestion;
  token: string;
  hasCompletedRegularQuestions: boolean;
  onError: (cause: unknown, fallback: string) => void;
};

/**
 * The codebase step before its start. Starting it renders the page again, now
 * with the step's material: this view never holds it.
 */
export function ExerciseAttemptCodebaseIntro({
  exerciseTitle,
  question,
  token,
  hasCompletedRegularQuestions,
  onError,
}: ExerciseAttemptCodebaseIntroProps) {
  const [isPending, startTransition] = useTransition();

  const handleStart = () =>
    startTransition(async () => {
      try {
        unwrap(await startCodebaseStepAction(token));
      } catch (cause) {
        onError(cause, "Impossibile avviare la fase pratica");
      }
    });

  return (
    <div className="flex flex-col justify-center items-center p-4 min-h-dvh">
      <Card className="w-full max-w-xl">
        <CardHeader className="text-center">
          <div className="flex justify-center">
            <BrandLockup />
          </div>
          {hasCompletedRegularQuestions && (
            <div className="flex justify-center items-center gap-2 bg-success/10 mx-auto mt-2 px-3 py-1.5 rounded-full text-success text-sm">
              <CheckCircle className="size-4" />
              Risposte salvate con successo
            </div>
          )}
          <CardTitle className="mt-2 text-2xl">
            Fase pratica su codebase
          </CardTitle>
          <CardDescription>{exerciseTitle}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-2 p-4 border rounded-lg">
            <p className="font-semibold text-base">{question.question}</p>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="secondary" className="gap-1 font-normal">
                {question.source === "zip" ? (
                  <>
                    <FileArchive className="size-3.5" />
                    Archivio ZIP da scaricare
                  </>
                ) : (
                  <>
                    <GitBranch className="size-3.5" />
                    Repository Git da clonare
                  </>
                )}
              </Badge>
              {question.timeLimit ? (
                <Badge variant="outline" className="gap-1 font-normal">
                  <Clock className="size-3.5" />
                  Tempo a disposizione: {question.timeLimit} minuti
                </Badge>
              ) : null}
            </div>
          </div>

          <p className="text-muted-foreground text-sm">
            Quando sei pronto e l&apos;intervistatore ti dà il via, avvia la
            fase pratica per accedere al materiale e lavorare in locale sul
            tuo computer.
          </p>
        </CardContent>
        <CardFooter>
          <Button
            type="button"
            className="w-full"
            onClick={handleStart}
            disabled={isPending}
          >
            <Play className="mr-1.5 size-4" />
            Inizia fase pratica
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
