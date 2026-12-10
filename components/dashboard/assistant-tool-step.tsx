"use client";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { describeToolInput, describeToolOutput } from "@/lib/assistant/tool-summary";
import { cn } from "cn";
import { AlertTriangle, Check, ChevronDown, Loader2 } from "lucide-react";
import { useState } from "react";

/**
 * One tool call of an assistant reply: what it asked for inline, and what it
 * returned (or why it failed) once opened.
 */
export function AssistantToolStep({
  name,
  label,
  state,
  input,
  output,
  errorText,
}: {
  name: string;
  label: string;
  state: string | undefined;
  input: unknown;
  output: unknown;
  errorText?: string;
}) {
  const [open, setOpen] = useState(false);
  const request = describeToolInput(name, input);
  const outcome = describeToolOutput(name, state, output, errorText);
  const running = state !== "output-available" && state !== "output-error";
  const failed = outcome?.failed ?? false;

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="max-w-full">
      <CollapsibleTrigger
        disabled={!outcome}
        render={
          <button
            type="button"
            aria-expanded={open}
            className={cn(
              "flex max-w-full items-center gap-1 rounded-md px-2 py-0.5 text-left text-[11px] transition-colors",
              failed
                ? "bg-destructive/10 text-destructive hover:bg-destructive/15"
                : "bg-secondary text-secondary-foreground hover:bg-secondary/80",
              !outcome && "cursor-default",
            )}
          />
        }
      >
        {running ? (
          <Loader2 className="size-3 shrink-0 animate-spin" />
        ) : failed ? (
          <AlertTriangle className="size-3 shrink-0" />
        ) : (
          <Check className="size-3 shrink-0" />
        )}
        <span className="shrink-0">{label}</span>
        {request && (
          <span className="min-w-0 truncate text-muted-foreground">
            · {request}
          </span>
        )}
        {outcome && (
          <ChevronDown
            className={cn(
              "size-3 shrink-0 transition-transform",
              open && "rotate-180",
            )}
          />
        )}
      </CollapsibleTrigger>
      {outcome && (
        <CollapsibleContent>
          <p
            className={cn(
              "mt-1 border-l-2 pl-2 text-[11px] leading-relaxed",
              failed
                ? "border-destructive/50 text-destructive"
                : "text-muted-foreground",
            )}
          >
            {request && <span className="block">Richiesta: {request}</span>}
            <span className="block">
              {failed ? "Errore" : "Risultato"}: {outcome.text}
            </span>
          </p>
        </CollapsibleContent>
      )}
    </Collapsible>
  );
}
