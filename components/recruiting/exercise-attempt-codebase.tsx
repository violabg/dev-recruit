"use client";

import { ExerciseAttemptTimer } from "@/components/recruiting/exercise-attempt-timer";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { startCodebaseStepAction } from "@/lib/actions/exercise-attempts";
import type { SavedQuestion } from "@/lib/schemas";
import { errorMessage, unwrap } from "@/lib/utils/action-result";
import { formatArchiveSize, isSafeHttpUrl } from "@/lib/utils/codebase-url";
import { getRemainingSeconds } from "@/lib/utils/exercise-attempt-utils";
import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  GitBranch,
  Play,
} from "lucide-react";
import { useCallback, useState, useTransition } from "react";
import { toast } from "@/components/ui/toast";

type ExerciseAttemptCodebaseProps = {
  exerciseTitle: string;
  candidateName: string;
  question: SavedQuestion;
  token: string;
  initialCodebaseStartedAt: string | null;
  hasCompletedRegularQuestions: boolean;
  onInactive: () => void;
};

export function ExerciseAttemptCodebase({
  exerciseTitle,
  candidateName,
  question,
  token,
  initialCodebaseStartedAt,
  hasCompletedRegularQuestions,
  onInactive,
}: ExerciseAttemptCodebaseProps) {
  const [startedAt, setStartedAt] = useState<string | null>(
    initialCodebaseStartedAt,
  );
  const timeLimit = question.timeLimit ?? null;
  const initialRemaining = getRemainingSeconds(startedAt, timeLimit);
  const [timeRemaining, setTimeRemaining] = useState<number | null>(
    initialRemaining,
  );
  const [isTimeExpired, setIsTimeExpired] = useState(
    () => initialRemaining !== null && initialRemaining === 0,
  );
  const [isPending, startTransition] = useTransition();

  const repoUrl = question.repositoryUrl?.trim();
  const archiveUrl = question.archiveUrl?.trim();
  const sizeLabel = formatArchiveSize(question.archiveSize);

  const handleStartPhaseTwo = () => {
    startTransition(async () => {
      try {
        const result = unwrap(await startCodebaseStepAction(token));
        setStartedAt(result.codebaseStartedAt);
        if (timeLimit) {
          const remaining = getRemainingSeconds(
            result.codebaseStartedAt,
            timeLimit,
          );
          setTimeRemaining(remaining);
          if (remaining === 0) setIsTimeExpired(true);
        }
      } catch (cause) {
        const message = errorMessage(
          cause,
          "Impossibile avviare la fase pratica",
        );
        if (message === "L'esercizio non è più attivo") {
          onInactive();
          return;
        }
        toast.error("Errore", { description: message });
      }
    });
  };

  const handleTimeExpired = useCallback(() => {
    setIsTimeExpired(true);
  }, []);

  const copyCloneCommand = async () => {
    if (!repoUrl) return;
    await navigator.clipboard.writeText(`git clone ${repoUrl}`);
    toast.success("Comando git clone copiato");
  };

  if (!startedAt) {
    return (
      <div className="flex flex-col justify-center items-center p-4 min-h-dvh">
        <Card className="w-full max-w-xl">
          <CardHeader className="text-center">
            <div className="flex justify-center items-center gap-2 text-primary">
              <BrainCircuit className="w-6 h-6" />
              <h2 className="font-bold text-xl">DevRecruit AI</h2>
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
                  {archiveUrl ? (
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
                {timeLimit ? (
                  <Badge variant="outline" className="gap-1 font-normal">
                    <Clock className="size-3.5" />
                    Tempo a disposizione: {timeLimit} minuti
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
              onClick={handleStartPhaseTwo}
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

  return (
    <div className="flex flex-col min-h-dvh">
      <header className="top-0 z-10 sticky bg-background border-b">
        <div className="flex justify-between items-center m-auto px-4 h-16 container">
          <div className="flex items-center gap-2">
            <BrainCircuit className="w-5 h-5 text-primary" />
            <span className="font-bold">DevRecruit AI</span>
          </div>
          <div className="flex items-center gap-4">
            {timeLimit ? (
              <ExerciseAttemptTimer
                timeRemaining={timeRemaining}
                isStarted
                isCompleted={false}
                isTimeExpired={isTimeExpired}
                onTimeExpired={handleTimeExpired}
                totalTimeSeconds={timeLimit * 60}
              />
            ) : null}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1 m-auto p-4 md:p-6 max-w-3xl container">
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div>
              <p className="text-muted-foreground text-sm">
                Fase pratica su codebase
              </p>
              <h1 className="font-bold text-2xl">{exerciseTitle}</h1>
            </div>
            <span className="font-medium text-sm">{candidateName}</span>
          </div>

          {isTimeExpired && (
            <div className="flex items-start gap-3 bg-warning/10 p-4 border border-warning/30 rounded-lg text-sm">
              <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning" />
              <div>
                <p className="font-semibold text-warning">
                  Tempo a disposizione terminato
                </p>
                <p className="text-muted-foreground">
                  Il timer della fase pratica è scaduto. Confrontati con
                  l&apos;intervistatore per rivedere il lavoro svolto.
                </p>
              </div>
            </div>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-xl">{question.question}</CardTitle>
              {question.keywords && question.keywords.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {question.keywords.map((tag) => (
                    <Badge
                      key={tag}
                      variant="secondary"
                      className="font-normal text-xs"
                    >
                      {tag}
                    </Badge>
                  ))}
                </div>
              )}
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              {repoUrl && (
                <div className="flex flex-col gap-3 bg-muted/40 p-4 border rounded-lg">
                  <div className="flex items-center gap-2 font-medium text-sm">
                    <GitBranch className="size-4 text-primary" />
                    Repository Git
                  </div>
                  <code className="block bg-background p-3 border rounded-md font-mono text-xs break-all">
                    git clone {repoUrl}
                  </code>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="default"
                      size="sm"
                      onClick={copyCloneCommand}
                    >
                      <Copy className="mr-1.5 size-4" />
                      Copia comando git clone
                    </Button>
                    {isSafeHttpUrl(repoUrl) && (
                      <a
                        href={repoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={buttonVariants({
                          variant: "outline",
                          size: "sm",
                        })}
                      >
                        <ExternalLink className="mr-1.5 size-4" />
                        Apri repository
                      </a>
                    )}
                  </div>
                </div>
              )}

              {archiveUrl && isSafeHttpUrl(archiveUrl) && (
                <div className="flex flex-wrap justify-between items-center gap-3 bg-muted/40 p-4 border rounded-lg">
                  <div className="flex items-center gap-3 min-w-0">
                    <FileArchive className="size-6 shrink-0 text-primary" />
                    <div className="flex flex-col min-w-0">
                      <span className="font-medium text-sm truncate">
                        {question.archiveName || "Archivio ZIP della codebase"}
                      </span>
                      {sizeLabel && (
                        <span className="text-muted-foreground text-xs">
                          {sizeLabel}
                        </span>
                      )}
                    </div>
                  </div>
                  <a
                    href={archiveUrl}
                    download={question.archiveName || true}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonVariants({ variant: "default", size: "sm" })}
                  >
                    <Download className="mr-1.5 size-4" />
                    Scarica archivio ZIP
                  </a>
                </div>
              )}

              {question.explanation && (
                <div className="flex flex-col gap-2">
                  <h2 className="font-semibold text-base">Istruzioni</h2>
                  <p className="text-sm leading-relaxed whitespace-pre-wrap">
                    {question.explanation}
                  </p>
                </div>
              )}

              <p className="pt-2 border-t text-muted-foreground text-xs">
                Lavora sul progetto sul tuo computer seguendo le indicazioni
                dell&apos;intervistatore. Questa pagina resta disponibile per
                tutta la durata della sessione.
              </p>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
