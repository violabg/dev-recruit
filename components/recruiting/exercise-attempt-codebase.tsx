"use client";

import { BrandLockup } from "@/components/brand/spindox";
import { ExerciseAttemptTimer } from "@/components/recruiting/exercise-attempt-timer";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { CandidateQuestion, CodebaseMaterial } from "@/lib/data/exercise-attempts";
import { formatArchiveSize, isSafeHttpUrl } from "@/lib/utils/codebase-url";
import { getRemainingSeconds } from "@/lib/utils/exercise-attempt-utils";
import {
  AlertTriangle,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  GitBranch,
} from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "@/components/ui/toast";

type ExerciseAttemptCodebaseProps = {
  exerciseTitle: string;
  candidateName: string;
  question: CandidateQuestion;
  material: CodebaseMaterial;
  startedAt: string | null;
};

/** The codebase step once started: its material and its own clock */
export function ExerciseAttemptCodebase({
  exerciseTitle,
  candidateName,
  question: { question, timeLimit },
  material,
  startedAt,
}: ExerciseAttemptCodebaseProps) {
  // Seconds left when the step opens; the timer counts down from here
  const [timeRemaining] = useState(() => getRemainingSeconds(startedAt, timeLimit));
  const [isTimeExpired, setIsTimeExpired] = useState(timeRemaining === 0);

  const { archiveName, instructions, tags } = material;
  const repoUrl = material.repositoryUrl?.trim();
  const archiveUrl = material.archiveUrl?.trim();
  const sizeLabel = formatArchiveSize(material.archiveSize);

  const handleTimeExpired = useCallback(() => {
    setIsTimeExpired(true);
  }, []);

  const copyCloneCommand = async () => {
    if (!repoUrl) return;
    await navigator.clipboard.writeText(`git clone ${repoUrl}`);
    toast.success("Comando git clone copiato");
  };

  return (
    <div className="flex flex-col min-h-dvh">
      <header className="top-0 z-10 sticky bg-background border-b">
        <div className="flex justify-between items-center m-auto px-4 h-16 container">
          <BrandLockup />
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
              <CardTitle className="text-xl">{question}</CardTitle>
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {tags.map((tag) => (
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
                        {archiveName || "Archivio ZIP della codebase"}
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
                    download={archiveName || true}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonVariants({ variant: "default", size: "sm" })}
                  >
                    <Download className="mr-1.5 size-4" />
                    Scarica archivio ZIP
                  </a>
                </div>
              )}

              {instructions && (
                <div className="flex flex-col gap-2">
                  <h2 className="font-semibold text-base">Istruzioni</h2>
                  <p className="text-sm leading-relaxed whitespace-pre-wrap">
                    {instructions}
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
