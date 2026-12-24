"use client";

import type { PromptSuggestion } from "@/lib/assistant/follow-up-prompts";
import { cn } from "cn";
import { ArrowUpRight, PenLine } from "lucide-react";

/** Ready prompts: one sent at once, or one put in the message field to complete */
export function AssistantSuggestions({
  suggestions,
  compact = false,
  onPick,
}: {
  suggestions: PromptSuggestion[];
  /** Tighter rows, under a reply */
  compact?: boolean;
  onPick: (suggestion: PromptSuggestion) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      {suggestions.map((suggestion) => {
        const isDraft = suggestion.mode === "draft";
        return (
          <button
            key={suggestion.prompt}
            type="button"
            onClick={() => onPick(suggestion)}
            title={
              isDraft
                ? "Inserisce nel campo messaggio da personalizzare prima dell'invio"
                : "Avvia subito questa richiesta"
            }
            className={cn(
              "flex items-start justify-between gap-2 rounded-lg border text-left text-sm text-foreground transition-colors hover:bg-muted",
              isDraft && "border-dashed",
              compact
                ? cn("px-2.5 py-1.5", isDraft ? "bg-card/50" : "bg-card/80")
                : cn("px-3 py-2", isDraft ? "bg-card/60" : "bg-card"),
            )}
          >
            <span className="min-w-0 flex-1">{suggestion.prompt}</span>
            {isDraft ? (
              <PenLine
                aria-hidden="true"
                className={cn(
                  "mt-0.5 shrink-0 text-muted-foreground",
                  compact ? "size-3" : "size-3.5",
                )}
              />
            ) : (
              <ArrowUpRight
                aria-hidden="true"
                className={cn(
                  "mt-0.5 shrink-0 text-muted-foreground",
                  compact ? "size-3" : "size-3.5",
                )}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
