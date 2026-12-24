"use client";

import { DemoResetButton } from "@/components/demo/demo-reset-button";
import { Badge } from "@/components/ui/badge";
import {
  HR_DEMO_IRENE_DOCX_PUBLIC,
  HR_DEMO_SOFIA_PDF_PUBLIC,
  type DemoChapter,
} from "@/lib/demo/walkthrough";
import { Download, FileText } from "lucide-react";

/** What the open chapter shows, with its own reset and the CVs to download */
export function DemoChapterIntro({
  chapter,
  isResetting,
  isNavigating,
  onReset,
}: {
  chapter: DemoChapter;
  isResetting: boolean;
  isNavigating: boolean;
  onReset: () => void;
}) {
  return (
    <>
      <div className="rounded-xl border bg-card px-3.5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="text-xs">
              {chapter.badge}
            </Badge>
            <h2
              id={`chapter-${chapter.id}`}
              className="font-display text-base font-bold text-heading"
            >
              {chapter.title}
            </h2>
          </div>
          <span className="text-xs text-muted-foreground">
            {chapter.duration} · {chapter.rolesSummary}
          </span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {chapter.summary}
        </p>
        {chapter.ownReset && (
          <DemoResetButton
            isResetting={isResetting}
            isNavigating={isNavigating}
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={onReset}
          >
            Ripristina solo questo capitolo
          </DemoResetButton>
        )}
      </div>

      {chapter.showDownloads && (
        <div
          aria-label="CV di fantasia per questo capitolo"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed bg-muted/30 px-3.5 py-2.5"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-foreground">
            <FileText
              className="size-3.5 shrink-0 text-primary"
              aria-hidden="true"
            />
            <span>CV di prova (PDF + Word)</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <a
              href={HR_DEMO_SOFIA_PDF_PUBLIC}
              download
              className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <Download className="size-3" aria-hidden="true" />
              Sofia Riva (PDF)
            </a>
            <a
              href={HR_DEMO_IRENE_DOCX_PUBLIC}
              download
              className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <Download className="size-3" aria-hidden="true" />
              Irene Moretti (Word)
            </a>
          </div>
        </div>
      )}
    </>
  );
}
