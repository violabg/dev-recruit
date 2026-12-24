"use client";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HR_DEMO_CHAPTERS, type DemoChapter } from "@/lib/demo/walkthrough";
import { cn } from "cn";
import { Check } from "lucide-react";

/** The chapters of the demo, each with its progress */
export function DemoChapterTabs({
  activeChapterId,
  completedSteps,
  onSelect,
}: {
  activeChapterId: string;
  completedSteps: string[];
  onSelect: (chapter: DemoChapter) => void;
}) {
  return (
    <Tabs
      value={activeChapterId}
      onValueChange={(nextId) => {
        const targetChapter = HR_DEMO_CHAPTERS.find(
          (chapter) => chapter.id === nextId,
        );
        if (targetChapter) onSelect(targetChapter);
      }}
    >
      <TabsList
        aria-label="Capitoli della demo"
        className="grid h-auto group-data-horizontal/tabs:h-auto w-full grid-cols-2 gap-2 bg-transparent p-0"
      >
        {HR_DEMO_CHAPTERS.map((chapter) => {
          const isSelected = chapter.id === activeChapterId;
          const doneInChapter = chapter.steps.filter((s) =>
            completedSteps.includes(s.id),
          ).length;
          const allDone = doneInChapter === chapter.steps.length;

          return (
            <TabsTrigger
              key={chapter.id}
              value={chapter.id}
              className={cn(
                "flex h-auto flex-col items-stretch justify-start gap-1 last:odd:col-span-2 rounded-xl border p-2.5 text-left whitespace-normal transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isSelected
                  ? "border-primary bg-primary/8 ring-1 ring-primary/25 shadow-xs"
                  : "bg-card hover:bg-muted/50",
              )}
            >
              <div className="flex w-full items-center justify-between gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wide text-primary-ink">
                  {chapter.badge} · {chapter.duration}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-0.5 text-[11px] font-medium tabular-nums",
                    allDone ? "text-success" : "text-muted-foreground",
                  )}
                >
                  {allDone && <Check className="size-3" />}
                  {doneInChapter}/{chapter.steps.length}
                </span>
              </div>
              <span className="font-display text-sm font-semibold leading-snug text-heading">
                {chapter.shortTitle}
              </span>
              <span className="text-[11px] text-muted-foreground truncate">
                {chapter.rolesSummary}
              </span>
            </TabsTrigger>
          );
        })}
      </TabsList>
    </Tabs>
  );
}
