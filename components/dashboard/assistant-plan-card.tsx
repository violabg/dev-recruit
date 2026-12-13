"use client";

import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import { executeAssistantPlanStepAction } from "@/lib/actions/assistant-plan";
import type {
  AssistantPlan,
  AssistantStepOutputData,
} from "@/lib/schemas/assistant-plan";
import { cn } from "cn";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Circle,
  ListChecks,
  Loader2,
  Play,
  Square,
  StepForward,
  XCircle,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "@/components/ui/toast";

type StepStatus = "pending" | "running" | "done" | "error";

type StepRuntimeState = {
  status: StepStatus;
  summary?: string;
  path?: string;
  error?: string;
};

/** Cleans double-escaped quotes occasionally emitted inside LLM JSON strings. */
function cleanDisplayText(value: string): string {
  return value.replace(/\\"/g, '"');
}

/**
 * Interactive multi-step execution card rendered inside an assistant message
 * when `propose_plan` returns a validated plan. No database write happens
 * until the user explicitly clicks "Avvia piano" or "Un passo".
 */
export function AssistantPlanCard({ plan }: { plan: AssistantPlan }) {
  const router = useRouter();
  const pathname = usePathname();
  const { run } = useAction();

  const [stepStates, setStepStates] = useState<Record<string, StepRuntimeState>>(
    () =>
      Object.fromEntries(
        plan.steps.map((step) => [step.id, { status: "pending" as const }]),
      ),
  );
  const [isRunning, setIsRunning] = useState(false);

  const outputsRef = useRef<Record<string, AssistantStepOutputData>>({});
  const stopRequestedRef = useRef(false);
  const isRunningRef = useRef(false);

  const completedCount = plan.steps.filter(
    (step) => stepStates[step.id]?.status === "done",
  ).length;
  const allDone = completedCount === plan.steps.length;
  const hasError = plan.steps.some(
    (step) => stepStates[step.id]?.status === "error",
  );

  const finalPath = (() => {
    for (let i = plan.steps.length - 1; i >= 0; i--) {
      const path = stepStates[plan.steps[i].id]?.path;
      if (path) return path;
    }
    return undefined;
  })();

  const executeSteps = async (mode: "all" | "single") => {
    if (isRunningRef.current) return;

    const startIndex = plan.steps.findIndex((step) => {
      const status = stepStates[step.id]?.status ?? "pending";
      return status === "pending" || status === "error";
    });
    if (startIndex === -1) return;

    isRunningRef.current = true;
    stopRequestedRef.current = false;
    setIsRunning(true);

    const endIndex = mode === "single" ? startIndex : plan.steps.length - 1;
    let succeededThisRun = 0;
    let lastCompletedPath: string | undefined;
    let completedAllNow = false;

    try {
      for (let i = startIndex; i <= endIndex; i++) {
        if (stopRequestedRef.current) break;

        const step = plan.steps[i];
        setStepStates((prev) => ({
          ...prev,
          [step.id]: { status: "running" },
        }));

        let stepError: string | undefined;
        const result = await run(
          () =>
            executeAssistantPlanStepAction({
              step,
              priorOutputs: { ...outputsRef.current },
            }),
          {
            error: "Passaggio non riuscito",
            onError: (message) => {
              stepError = message;
            },
          },
        );

        if (!result) {
          setStepStates((prev) => ({
            ...prev,
            [step.id]: {
              status: "error",
              error: stepError ?? "Passaggio non riuscito",
            },
          }));
          break;
        }

        outputsRef.current[step.id] = result.data;
        succeededThisRun += 1;
        if (result.path) {
          lastCompletedPath = result.path;
        }

        setStepStates((prev) => ({
          ...prev,
          [step.id]: {
            status: "done",
            summary: result.summary,
            path: result.path,
          },
        }));

        if (i === plan.steps.length - 1) {
          completedAllNow = true;
        }
      }
    } finally {
      isRunningRef.current = false;
      setIsRunning(false);
    }

    if (succeededThisRun > 0) {
      if (completedAllNow) {
        toast.success("Piano completato");
        if (lastCompletedPath && lastCompletedPath !== pathname) {
          router.push(lastCompletedPath as Route);
        } else {
          router.refresh();
        }
      } else {
        router.refresh();
      }
    }
  };

  const handleStop = () => {
    stopRequestedRef.current = true;
  };

  return (
    <div
      className="flex flex-col gap-2.5 rounded-xl border bg-card p-3 text-xs text-foreground shadow-xs"
      aria-label={`Piano operativo: ${plan.title}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <ListChecks
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-primary"
          />
          <div className="min-w-0">
            <p className="font-semibold leading-snug text-foreground">
              {cleanDisplayText(plan.title)}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
              {cleanDisplayText(plan.summary)}
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-secondary-foreground tabular-nums">
          {completedCount}/{plan.steps.length}
        </span>
      </div>

      <ol className="flex flex-col gap-2 border-t border-border/60 pt-2">
        {plan.steps.map((step, index) => {
          const state = stepStates[step.id] ?? { status: "pending" as const };
          return (
            <li
              key={step.id}
              className={cn(
                "flex items-start gap-2 rounded-lg px-2 py-1.5 transition-colors",
                state.status === "running" && "bg-primary/5",
                state.status === "done" && "bg-muted/40",
                state.status === "error" && "bg-destructive/10",
              )}
            >
              <span className="mt-0.5 shrink-0" aria-hidden="true">
                {state.status === "running" ? (
                  <Loader2 className="size-3.5 animate-spin text-primary" />
                ) : state.status === "done" ? (
                  <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : state.status === "error" ? (
                  <XCircle className="size-3.5 text-destructive" />
                ) : (
                  <Circle className="size-3.5 text-muted-foreground/60" />
                )}
              </span>

              <div className="min-w-0 flex-1">
                <p className="font-medium leading-snug">
                  <span className="mr-1 text-muted-foreground tabular-nums">
                    {index + 1}.
                  </span>
                  {cleanDisplayText(step.label)}
                </p>

                {step.details && step.details.length > 0 && state.status !== "done" && (
                  <ul className="mt-0.5 flex flex-col gap-0.5 text-[11px] text-muted-foreground">
                    {step.details.map((detail, detailIdx) => (
                      <li key={detailIdx}>· {cleanDisplayText(detail)}</li>
                    ))}
                  </ul>
                )}

                {step.warning && (
                  <p className="mt-1 flex items-start gap-1 text-[11px] text-amber-700 dark:text-amber-400">
                    <AlertTriangle
                      aria-hidden="true"
                      className="mt-0.5 size-3 shrink-0"
                    />
                    <span>{cleanDisplayText(step.warning)}</span>
                  </p>
                )}

                {state.status === "done" && state.summary && (
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                    <span>{state.summary}</span>
                    {state.path && (
                      <Link
                        href={state.path as Route}
                        className="inline-flex items-center gap-0.5 font-medium text-primary underline-offset-2 hover:underline"
                      >
                        Apri
                        <ArrowUpRight className="size-3" aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                )}

                {state.status === "error" && state.error && (
                  <p className="mt-0.5 text-[11px] text-destructive">
                    {state.error}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
        {allDone ? (
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              Tutti i passaggi completati
            </span>
            {finalPath && (
              <Link
                href={finalPath as Route}
                className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
              >
                Apri risultato
                <ArrowUpRight className="size-3" aria-hidden="true" />
              </Link>
            )}
          </div>
        ) : isRunning ? (
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-[11px] text-muted-foreground">
              Esecuzione in corso…
            </span>
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={handleStop}
            >
              <Square className="size-3" />
              Ferma
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="xs"
              variant="default"
              onClick={() => void executeSteps("all")}
            >
              <Play className="size-3" />
              {completedCount > 0 || hasError ? "Riprendi piano" : "Avvia piano"}
            </Button>
            {plan.steps.length > 1 && (
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => void executeSteps("single")}
              >
                <StepForward className="size-3" />
                Un passo
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
