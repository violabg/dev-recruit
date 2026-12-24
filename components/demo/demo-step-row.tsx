"use client";

import { personaBadgeStyles } from "@/components/demo/persona-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { DemoStep } from "@/lib/demo/walkthrough";
import { cn } from "cn";
import { ChevronDown } from "lucide-react";

/** A closed step of the chapter: opens on click */
export function DemoStepRow({
  step,
  stepIdx,
  isDone,
  onToggleDone,
  onSelect,
}: {
  step: DemoStep;
  stepIdx: number;
  isDone: boolean;
  onToggleDone: () => void;
  onSelect: () => void;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-2.5 rounded-xl border bg-card px-3 py-2.5 transition-colors hover:bg-muted/40",
        isDone && "opacity-75",
      )}
    >
      <Checkbox
        checked={isDone}
        onCheckedChange={onToggleDone}
        aria-label={`Segna completato: ${step.title}`}
      />
      <Button
        type="button"
        variant="ghost"
        onClick={onSelect}
        className="flex h-auto min-w-0 flex-1 items-center justify-between gap-2 px-1 py-0.5 text-left font-normal hover:bg-transparent"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-muted-foreground tabular-nums">
              {stepIdx + 1}.
            </span>
            <span
              className={cn(
                "text-sm font-semibold text-foreground truncate",
                isDone && "line-through text-muted-foreground",
              )}
            >
              {step.title}
            </span>
            {step.optional && (
              <Badge variant="outline" className="text-[10px]">
                Facoltativo
              </Badge>
            )}
          </div>
          <span className="text-[11px] text-muted-foreground">
            {personaBadgeStyles(step).label}
          </span>
        </div>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
      </Button>
    </div>
  );
}
