"use client";

import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { useAgentUndo } from "@/hooks/use-agent-undo";
import { useShortcutHint } from "@ui-sdk/react/shortcuts";
import { Sparkles, Trash2, Undo2, X } from "lucide-react";

/** The panel's title, with the undo of the assistant's edits, clear and close */
export function AssistantPanelHeader({
  undoSummary,
  isUndoing,
  canClear,
  onUndo,
  onClear,
  onClose,
}: {
  undoSummary: ReturnType<typeof useAgentUndo>["summary"];
  isUndoing: boolean;
  canClear: boolean;
  onUndo: () => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const undoHint = useShortcutHint("mod+z");

  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-b bg-popover px-4 py-3">
      <div className="flex items-center gap-2 min-w-0">
        <Sparkles className="size-4 shrink-0 text-primary" />
        <div className="min-w-0">
          <h2 className="font-heading text-sm font-semibold leading-none truncate">
            Assistente DevRecruit
          </h2>
          <p className="mt-1 text-xs text-muted-foreground truncate">
            Cerca candidature, prepara sessioni e compila moduli in anteprima
          </p>
        </div>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        {undoSummary.count > 0 && (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isUndoing}
                  aria-keyshortcuts={undoHint.ariaKeyshortcuts}
                  onClick={() => onUndo()}
                />
              }
            >
              <Undo2 className="size-3.5" />
              Annulla AI ({undoSummary.count})
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-xs">
              <p className="font-medium">
                Annulla modifiche AI ({undoHint.text})
              </p>
              <p className="text-[11px] opacity-85">
                Preserva le modifiche manuali fatte dopo.
              </p>
              {undoSummary.descriptions.length > 0 && (
                <ul className="mt-1 space-y-0.5 text-[11px] opacity-90">
                  {undoSummary.descriptions.map((desc, idx) => (
                    <li key={idx}>· {desc}</li>
                  ))}
                </ul>
              )}
            </TooltipContent>
          </Tooltip>
        )}
        {canClear && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Svuota conversazione"
            onClick={onClear}
          >
            <Trash2 className="size-3.5" />
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Chiudi assistente"
          onClick={onClose}
        >
          <X className="size-4" />
        </Button>
      </div>
    </div>
  );
}
