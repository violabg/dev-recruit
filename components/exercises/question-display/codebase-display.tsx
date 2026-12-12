"use client";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import type { FlexibleQuestion } from "@/lib/schemas";
import { formatArchiveSize, isSafeHttpUrl } from "@/lib/utils/codebase-url";
import {
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  GitBranch,
} from "lucide-react";
import { toast } from "@/components/ui/toast";

type CodebaseDisplayProps = {
  question: FlexibleQuestion;
};

export function CodebaseDisplay({ question }: CodebaseDisplayProps) {
  const repoUrl = question.repositoryUrl?.trim();
  const archiveUrl = question.archiveUrl?.trim();
  const sizeLabel = formatArchiveSize(question.archiveSize);

  const copyCloneCommand = async () => {
    if (!repoUrl) return;
    await navigator.clipboard.writeText(`git clone ${repoUrl}`);
    toast.success("Comando git clone copiato");
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Badge variant="secondary" className="gap-1 font-normal">
          {archiveUrl ? (
            <>
              <FileArchive className="size-3.5" />
              Archivio ZIP
            </>
          ) : (
            <>
              <GitBranch className="size-3.5" />
              Repository Git
            </>
          )}
        </Badge>
        <Badge variant="outline" className="font-normal">
          Fase 2 · al termine delle domande
        </Badge>
        {question.timeLimit ? (
          <Badge variant="outline" className="gap-1 font-normal">
            <Clock className="size-3.5" />
            {question.timeLimit} minuti
          </Badge>
        ) : null}
      </div>

      {repoUrl && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/40 p-3 border rounded-md text-sm">
          <code className="font-mono text-xs break-all">
            git clone {repoUrl}
          </code>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={copyCloneCommand}
            >
              <Copy className="mr-1.5 size-3.5" />
              Copia git clone
            </Button>
            {isSafeHttpUrl(repoUrl) && (
              <a
                href={repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <ExternalLink className="mr-1.5 size-3.5" />
                Apri repository
              </a>
            )}
          </div>
        </div>
      )}

      {archiveUrl && isSafeHttpUrl(archiveUrl) && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/40 p-3 border rounded-md text-sm">
          <div className="flex items-center gap-2 min-w-0">
            <FileArchive className="size-4 shrink-0 text-primary" />
            <span className="font-medium truncate">
              {question.archiveName || "Archivio ZIP"}
            </span>
            {sizeLabel && (
              <span className="text-muted-foreground text-xs">{sizeLabel}</span>
            )}
          </div>
          <a
            href={archiveUrl}
            download={question.archiveName || true}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <Download className="mr-1.5 size-3.5" />
            Scarica ZIP
          </a>
        </div>
      )}

      {question.explanation && (
        <div className="bg-muted/20 p-3 border rounded-md">
          <p className="mb-1 font-medium text-muted-foreground text-xs">
            Istruzioni per il candidato
          </p>
          <p className="text-sm whitespace-pre-wrap">{question.explanation}</p>
        </div>
      )}

      {question.keywords && question.keywords.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {question.keywords.map((tag) => (
            <Badge key={tag} variant="outline" className="font-normal text-xs">
              {tag}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
