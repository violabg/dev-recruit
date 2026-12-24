"use client";

import { GuideText } from "@/components/demo/guide-text";
import { Button } from "@/components/ui/button";
import type { DemoActionItem, DemoStep } from "@/lib/demo/walkthrough";
import { cn } from "cn";
import { Check, Crosshair, Loader2, Play } from "lucide-react";

/** The actions of the open step, the current one marked and highlighted in the app */
export function DemoStepActions({
  step,
  doneActions,
  activeActionIndex,
  autoHighlight,
  appConnected,
  missingLabels,
  pinnedHighlight,
  runningTool,
  isResetting,
  onActivate,
  onRunTool,
}: {
  step: DemoStep;
  doneActions: number[];
  activeActionIndex: number;
  autoHighlight: boolean;
  appConnected: boolean;
  missingLabels: ReadonlySet<string>;
  pinnedHighlight: string | null;
  runningTool: string | null;
  isResetting: boolean;
  onActivate: (action: DemoActionItem, idx: number) => void;
  onRunTool: (idx: number, tool: NonNullable<DemoActionItem["tool"]>) => void;
}) {
  return (
    <ol className="flex flex-col gap-1.5">
      {step.actions.map((action, idx) => {
        const actionDone = doneActions.includes(idx);
        const isCurrentAction = idx === activeActionIndex;
        const hasHighlight = Boolean(action.highlight);
        const isMissing =
          hasHighlight &&
          action.highlight !== undefined &&
          missingLabels.has(action.highlight);
        const isPinnedHere =
          isCurrentAction &&
          autoHighlight &&
          appConnected &&
          hasHighlight &&
          pinnedHighlight === action.highlight;

        const activateAction = () => onActivate(action, idx);

        return (
          <li
            key={action.text}
            className={cn(
              "group flex items-start gap-2 rounded-lg border px-2.5 py-2 text-sm leading-relaxed transition-colors",
              isCurrentAction
                ? "border-warning/60 bg-warning/8"
                : actionDone
                  ? "border-success/25 bg-success/5 text-muted-foreground"
                  : "border-border/70 bg-background hover:bg-muted/40",
            )}
          >
            <button
              type="button"
              aria-label={`Attiva azione ${idx + 1}`}
              aria-pressed={isCurrentAction}
              onClick={activateAction}
              className={cn(
                "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring",
                actionDone
                  ? "bg-success text-white"
                  : isCurrentAction
                    ? "bg-warning text-background"
                    : "bg-muted text-muted-foreground hover:bg-muted-foreground/20",
              )}
            >
              {actionDone ? (
                <Check className="size-3" strokeWidth={3} />
              ) : (
                idx + 1
              )}
            </button>
            <div
              className="min-w-0 flex-1 cursor-pointer"
              onClick={activateAction}
            >
              <div className={cn(actionDone && "line-through")}>
                <GuideText text={action.text} />
              </div>
              {action.tool && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="mt-1.5"
                  disabled={runningTool !== null || isResetting}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (action.tool) onRunTool(idx, action.tool);
                  }}
                >
                  {runningTool === action.tool.kind ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Play className="size-3.5" />
                  )}
                  {action.tool.label}
                </Button>
              )}
              {isPinnedHere && (
                <div className="mt-1 flex items-center gap-1 text-[11px] font-medium text-warning">
                  <Crosshair className="size-3" />
                  {isMissing
                    ? "In attesa che l’elemento compaia nell’app…"
                    : "Evidenziato nell’app · cliccalo per avanzare"}
                </div>
              )}
            </div>
            {hasHighlight && appConnected && !isCurrentAction && (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={`Evidenzia azione ${idx + 1} nell’app`}
                title="Evidenzia nell’app"
                onClick={activateAction}
                className="mt-0.5 shrink-0 text-muted-foreground opacity-60 group-hover:opacity-100"
              >
                <Crosshair className="size-3.5" />
              </Button>
            )}
          </li>
        );
      })}
    </ol>
  );
}
