"use client";

import { GuideText } from "@/components/demo/guide-text";
import { personaBadgeStyles } from "@/components/demo/persona-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { DemoStep } from "@/lib/demo/walkthrough";
import { cn } from "cn";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Play,
  Sparkles,
  Undo2,
} from "lucide-react";
import type { ReactNode } from "react";

/** The open step: who acts, the page to open, its actions (`children`) and what to say */
export function DemoActiveStep({
  step,
  stepIdx,
  stepCount,
  isDone,
  allActionsDone,
  onScreen,
  isNavigating,
  navigationOff,
  appConnected,
  isResetting,
  autoDrivingStepId,
  didAutoDriveStepId,
  isCopied,
  showNotes,
  onToggleDone,
  onOpen,
  onAutoDrive,
  onUndoAutoDrive,
  onCopyPrompt,
  onComplete,
  children,
}: {
  step: DemoStep;
  stepIdx: number;
  stepCount: number;
  isDone: boolean;
  allActionsDone: boolean;
  /** The app window shows this step's page */
  onScreen: boolean;
  /** This step's page is opening */
  isNavigating: boolean;
  /** No page can be opened now */
  navigationOff: boolean;
  appConnected: boolean;
  isResetting: boolean;
  autoDrivingStepId: string | null;
  didAutoDriveStepId: string | null;
  isCopied: boolean;
  showNotes: boolean;
  onToggleDone: () => void;
  onOpen: (href?: string) => void;
  onAutoDrive: () => void;
  onUndoAutoDrive: () => void;
  onCopyPrompt: () => void;
  onComplete: () => void;
  children: ReactNode;
}) {
  const role = personaBadgeStyles(step);
  const RoleIcon = role.icon;

  return (
    <article
      id={step.id}
      aria-labelledby={`title-${step.id}`}
      className="rounded-xl border border-primary/50 bg-card shadow-xs ring-1 ring-primary/15 overflow-hidden"
    >
      {/* Role Header Stripe */}
      <div
        className={cn(
          "flex items-start justify-between gap-2 border-b px-3.5 py-2.5",
          role.banner,
        )}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                role.pill,
              )}
            >
              <RoleIcon className="size-3" aria-hidden="true" />
              {role.label}
            </span>
            {step.optional && (
              <Badge variant="outline" className="text-[10px]">
                Facoltativo
              </Badge>
            )}
          </div>
          <p className="mt-1 text-xs leading-snug text-foreground/90">
            {step.roleCue}
          </p>
        </div>
        <Checkbox
          checked={isDone}
          onCheckedChange={onToggleDone}
          aria-label={`Segna completato: ${step.title}`}
          className="mt-0.5"
        />
      </div>

      <div className="flex flex-col gap-3 p-3.5">
        <div>
          <h3
            id={`title-${step.id}`}
            className="font-display text-base font-bold text-heading"
          >
            {stepIdx + 1}. {step.title}
          </h3>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            <GuideText text={step.context} />
          </p>
        </div>

        {/* Smart Navigation Bar */}
        <div className="flex flex-wrap items-center gap-2">
          {onScreen ? (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-success/35 bg-success/10 px-2.5 py-1 text-xs font-medium text-success">
                <CheckCircle2 className="size-3.5" />
                Pagina pronta nell’app
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs text-muted-foreground"
                disabled={navigationOff}
                onClick={() => onOpen()}
              >
                {isNavigating ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <ArrowUpRight className="size-3" />
                )}
                Riapri
              </Button>
            </>
          ) : (
            <Button
              type="button"
              size="sm"
              variant={allActionsDone ? "outline" : "default"}
              disabled={navigationOff}
              onClick={() => onOpen()}
            >
              {isNavigating ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : step.copyPrompt ? (
                <Sparkles className="size-3.5" />
              ) : (
                <ArrowUpRight className="size-3.5" />
              )}
              {step.actionLabel}
            </Button>
          )}

          {step.secondaryLink && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={navigationOff}
              onClick={() => onOpen(step.secondaryLink?.href)}
            >
              <ArrowUpRight className="size-3.5" />
              {step.secondaryLink.label}
            </Button>
          )}

          {step.autoDrive && onScreen && appConnected && (
            <>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={autoDrivingStepId !== null || isResetting}
                onClick={onAutoDrive}
              >
                {autoDrivingStepId === step.id ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Play className="size-3.5" />
                )}
                {step.autoDrive.label}
              </Button>
              {didAutoDriveStepId === step.id &&
                step.autoDrive.mode === "stage" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={onUndoAutoDrive}
                  >
                    <Undo2 className="size-3.5" />
                    Annulla
                  </Button>
                )}
            </>
          )}
        </div>

        {/* Progressive Interactive Actions */}
        {children}

        {step.copyPrompt && (
          <div className="rounded-lg border border-dashed bg-muted/40 p-2.5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs italic leading-relaxed text-foreground">
                «{step.copyPrompt}»
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 shrink-0 text-xs"
                onClick={onCopyPrompt}
              >
                {isCopied ? (
                  <>
                    <Check className="size-3" />
                    Copiato
                  </>
                ) : (
                  <>
                    <Copy className="size-3" />
                    Copia
                  </>
                )}
              </Button>
            </div>
          </div>
        )}

        <p className="text-xs leading-relaxed text-foreground">
          <span className="font-semibold text-success">Fatto quando:</span>{" "}
          <GuideText text={step.doneWhen} />
        </p>

        {showNotes && (
          <div className="rounded-lg border bg-muted/35 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            <span className="font-semibold text-foreground">
              Spunto da dire:
            </span>{" "}
            {step.highlightText}
          </div>
        )}

        <div className="flex items-center justify-end border-t pt-2.5">
          <Button
            type="button"
            size="sm"
            variant={allActionsDone ? "default" : "outline"}
            onClick={onComplete}
          >
            {stepIdx + 1 < stepCount
              ? "Tappa completata · Prossima"
              : "Capitolo completato · Avanti"}
            <ArrowRight className="ml-1 size-3.5" />
          </Button>
        </div>
      </div>
    </article>
  );
}
