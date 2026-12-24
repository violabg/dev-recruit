"use client";

import { Button } from "@/components/ui/button";
import type { useAgentStagedChanges } from "@/hooks/use-agent-staged-changes";
import { savesByItself } from "@/lib/assistant/autosaved-pages";
import { Check, RotateCcw } from "lucide-react";

/** The assistant's preview on the page, to keep or to revert */
export function AssistantStagedBar({
  staged,
  requests,
  pathname,
  onKeep,
  onRevertLast,
  onRevertAll,
}: {
  staged: NonNullable<ReturnType<typeof useAgentStagedChanges>["staged"]>;
  /** How many requests have a preview still open */
  requests: number;
  pathname: string;
  onKeep: () => void;
  onRevertLast: () => void;
  onRevertAll: () => void;
}) {
  return (
    <div className="flex shrink-0 flex-col gap-2 border-b bg-primary/5 px-4 py-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium text-foreground">
            {savesByItself(pathname)
              ? "Compilato dall'AI, già nella bozza"
              : "Anteprima AI"}{" "}
            · {requests} {requests === 1 ? "richiesta" : "richieste"} (
            {staged.applied.length}{" "}
            {staged.applied.length === 1 ? "campo" : "campi"} nell&apos;ultima)
          </p>
          <p className="mt-0.5 text-muted-foreground">{staged.summary}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="default" onClick={onKeep}>
          <Check className="size-3" />
          Mantieni
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          data-demo-target="assistant-revert"
          onClick={onRevertLast}
        >
          <RotateCcw className="size-3" />
          {requests > 1 ? "Ripristina ultima" : "Ripristina"}
        </Button>
        {requests > 1 && (
          <Button type="button" size="sm" variant="ghost" onClick={onRevertAll}>
            Ripristina tutte
          </Button>
        )}
      </div>
    </div>
  );
}
