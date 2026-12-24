"use client";

import { DemoResetButton } from "@/components/demo/demo-reset-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import { Toolbar } from "@/components/ui/toolbar";
import { cn } from "cn";
import { Eye, EyeOff, MessageSquareText, RefreshCw } from "lucide-react";

/** The guide's title and progress, the link with the app window, and its preferences */
export function DemoHeader({
  completedCount,
  totalSteps,
  appConnected,
  isNavigating,
  isCheckingHealth,
  isResetting,
  autoHighlight,
  showNotes,
  onCheckHealth,
  onReset,
  onAutoHighlightChange,
  onShowNotesChange,
}: {
  completedCount: number;
  totalSteps: number;
  appConnected: boolean;
  isNavigating: boolean;
  isCheckingHealth: boolean;
  isResetting: boolean;
  autoHighlight: boolean;
  showNotes: boolean;
  onCheckHealth: () => void;
  onReset: () => void;
  onAutoHighlightChange: (on: boolean) => void;
  onShowNotesChange: (on: boolean) => void;
}) {
  return (
    <header className="sticky top-0 z-20 border-b border-t-4 border-t-primary bg-band/95 backdrop-blur px-3.5 py-2.5">
      <div className="mx-auto flex max-w-2xl flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                aria-hidden
                className="inline-block size-2.5 shrink-0 rounded-full bg-primary"
              />
              <h1 className="font-display text-base font-bold leading-tight text-heading truncate">
                Guida Demo POC
              </h1>
              <Badge variant="outline" className="text-xs" aria-live="polite">
                {completedCount}/{totalSteps}
              </Badge>
            </div>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              <span
                aria-hidden
                className={cn(
                  "inline-block size-1.5 rounded-full",
                  appConnected ? "bg-success" : "bg-muted-foreground/50",
                )}
              />
              {isNavigating
                ? "Apertura della pagina nell’app…"
                : appConnected
                  ? "Collegata alla finestra dell’app"
                  : "I pulsanti aprono una finestra dedicata dell’app"}
            </p>
          </div>

          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Ricontrolla stato dati demo"
              title="Ricontrolla stato dati demo"
              disabled={isCheckingHealth || isResetting}
              onClick={() => onCheckHealth()}
            >
              <RefreshCw
                className={cn("size-3.5", isCheckingHealth && "animate-spin")}
              />
            </Button>
            <DemoResetButton
              isResetting={isResetting}
              isNavigating={isNavigating}
              variant="outline"
              size="sm"
              onClick={onReset}
            >
              Ripristina
            </DemoResetButton>
          </div>
        </div>

        <Toolbar
          aria-label="Preferenze guida demo"
          className="flex flex-wrap items-center gap-1.5 border-0 bg-transparent p-0"
        >
          <Toggle
            pressed={autoHighlight}
            onPressedChange={onAutoHighlightChange}
            size="sm"
            variant="outline"
            className={cn(
              "h-7 rounded-full px-2.5 text-xs font-medium",
              autoHighlight
                ? "border-warning/50 bg-warning/12 text-foreground"
                : "border-border bg-background text-muted-foreground",
            )}
          >
            {autoHighlight ? (
              <Eye className="size-3 text-warning" />
            ) : (
              <EyeOff className="size-3" />
            )}
            Guida visiva {autoHighlight ? "attiva" : "spenta"}
          </Toggle>
          <Toggle
            pressed={showNotes}
            onPressedChange={onShowNotesChange}
            size="sm"
            variant="outline"
            className={cn(
              "h-7 rounded-full px-2.5 text-xs font-medium",
              showNotes
                ? "border-primary/40 bg-primary/10 text-foreground"
                : "border-border bg-background text-muted-foreground",
            )}
          >
            <MessageSquareText className="size-3" />
            Note presentatore {showNotes ? "visibili" : "nascoste"}
          </Toggle>
        </Toolbar>
      </div>
    </header>
  );
}
