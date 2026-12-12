"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/components/ui/toast";
import {
  checkHrDemoHealthAction,
  resetHrDemoAction,
  switchDemoPersonaAction,
} from "@/lib/actions/demo";
import {
  createDemoBridgeChannel,
  DEMO_APP_WINDOW_NAME,
  type DemoBridgeMessage,
} from "@/lib/demo/bridge";
import {
  ALL_HR_DEMO_STEPS,
  HR_DEMO_IRENE_DOCX_PUBLIC,
  HR_DEMO_PHASES,
  HR_DEMO_SOFIA_PDF_PUBLIC,
  type DemoPersona,
  type DemoStep,
  type HrDemoHealth,
} from "@/lib/demo/walkthrough";
import { cn } from "cn";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  UserRound,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

const STORAGE_KEY = "dr-hr-demo-completed-steps";

function readStoredSteps(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export function DemoCompanionClient({
  initialHealth,
}: {
  initialHealth: HrDemoHealth;
}) {
  const [health, setHealth] = useState<HrDemoHealth>(initialHealth);
  const [dismissedWarning, setDismissedWarning] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isCheckingHealth, setIsCheckingHealth] = useState(false);
  const [navigatingStepId, setNavigatingStepId] = useState<string | null>(null);
  const [copiedStepId, setCopiedStepId] = useState<string | null>(null);
  const [completedSteps, setCompletedSteps] = useState<string[]>(() =>
    readStoredSteps(),
  );
  const [appConnected, setAppConnected] = useState(false);
  const [appPathname, setAppPathname] = useState<string | null>(null);

  const channelRef = useRef<BroadcastChannel | null>(null);
  const appConnectedRef = useRef(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(completedSteps));
    } catch {
      // Ignore storage quota / private mode failures.
    }
  }, [completedSteps]);

  useEffect(() => {
    const channel = createDemoBridgeChannel();
    if (!channel) return;
    channelRef.current = channel;

    const onMessage = (event: MessageEvent<DemoBridgeMessage>) => {
      const msg = event.data;
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "pong" || msg.type === "location") {
        appConnectedRef.current = true;
        setAppConnected(true);
        setAppPathname(msg.pathname);
      }
    };

    channel.addEventListener("message", onMessage);
    channel.postMessage({
      type: "ping",
      id: `init-${Date.now()}`,
    } satisfies DemoBridgeMessage);

    return () => {
      channel.removeEventListener("message", onMessage);
      channel.close();
      if (channelRef.current === channel) {
        channelRef.current = null;
      }
    };
  }, []);

  const refreshHealth = useCallback(async () => {
    setIsCheckingHealth(true);
    try {
      const result = await checkHrDemoHealthAction();
      if (result.success) {
        const nextHealth: HrDemoHealth = {
          state: result.state,
          reasons: result.reasons,
        };
        setHealth(nextHealth);
        if (nextHealth.state !== "clean") {
          setDismissedWarning(false);
        }
      } else {
        toast.error(result.error);
      }
    } finally {
      setIsCheckingHealth(false);
    }
  }, []);

  // Re-check demo cleanliness whenever the companion window regains focus.
  useEffect(() => {
    const onFocus = () => {
      void refreshHealth();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refreshHealth]);

  const navigateApp = useCallback(
    async (
      stepKey: string,
      href: string,
      persona: DemoPersona | null,
    ) => {
      setNavigatingStepId(stepKey);
      try {
        let switchedPersona = false;
        if (persona) {
          const switched = await switchDemoPersonaAction(persona.email);
          if (!switched.success) {
            toast.error(switched.error);
            return;
          }
          switchedPersona = true;
        }

        const channel = channelRef.current;
        if (channel && appConnectedRef.current) {
          channel.postMessage({
            type: "navigate",
            href,
            hardReload: switchedPersona,
          } satisfies DemoBridgeMessage);
          setAppPathname(href);
          toast.success(
            persona
              ? `Aperto nell'app come ${persona.name}`
              : "Pagina aperta nell'app",
          );
          return;
        }

        // Fallback if the user opened /demo directly without an active app tab.
        const win = window.open(href, DEMO_APP_WINDOW_NAME);
        win?.focus();
      } finally {
        setNavigatingStepId(null);
      }
    },
    [],
  );

  const handleResetDemo = useCallback(async () => {
    setIsResetting(true);
    setConfirmResetOpen(false);
    try {
      const result = await resetHrDemoAction();
      if (!result.success) {
        toast.error(result.error);
        return;
      }

      setHealth(result.health);
      setDismissedWarning(false);
      setCompletedSteps([]);

      const channel = channelRef.current;
      if (channel && appConnectedRef.current) {
        channel.postMessage({
          type: "refresh",
          fallbackHref: "/dashboard/positions/hr-demo-backend",
        } satisfies DemoBridgeMessage);
      }

      toast.success(
        "Scenario Demo HR ripristinato. Utente riportato su Anna Conti.",
      );
    } finally {
      setIsResetting(false);
    }
  }, []);

  const toggleStep = (stepId: string) => {
    setCompletedSteps((prev) =>
      prev.includes(stepId)
        ? prev.filter((id) => id !== stepId)
        : [...prev, stepId],
    );
  };

  const handleCopyPrompt = async (step: DemoStep) => {
    if (!step.copyPrompt) return;
    try {
      await navigator.clipboard.writeText(step.copyPrompt);
      setCopiedStepId(step.id);
      toast.success("Prompt copiato negli appunti");
      window.setTimeout(() => {
        setCopiedStepId((current) => (current === step.id ? null : current));
      }, 2000);
    } catch {
      toast.error("Impossibile copiare automaticamente il prompt.");
    }
  };

  const completedCount = completedSteps.length;
  const totalSteps = ALL_HR_DEMO_STEPS.length;
  const showStaleBanner = health.state !== "clean" && !dismissedWarning;

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <AlertDialog open={confirmResetOpen} onOpenChange={setConfirmResetOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ripristinare i dati della demo?</AlertDialogTitle>
            <AlertDialogDescription>
              Verranno riportate allo stato iniziale solo le due posizioni Demo
              HR, le relative candidature (incluse eventuali prove inserite) e
              le valutazioni collegate. Il profilo attivo tornerà su Anna Conti.
              Gli altri dati presenti nel database non vengono toccati.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annulla</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => void handleResetDemo()}
            >
              Ripristina scenario demo
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <header className="sticky top-0 z-20 border-b border-t-4 border-t-primary bg-band/95 backdrop-blur px-4 py-3">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                aria-hidden
                className="inline-block size-2.5 shrink-0 rounded-full bg-primary"
              />
              <h1 className="font-display text-base font-bold leading-tight text-heading truncate">
                Guida Demo HR
              </h1>
              <Badge variant="outline" className="text-[11px]">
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
              {appConnected
                ? "Collegata alla finestra dell'app"
                : "I pulsanti aprono una finestra dedicata dell'app"}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Ricontrolla stato dati demo"
              title="Ricontrolla stato dati demo"
              disabled={isCheckingHealth || isResetting}
              onClick={() => void refreshHealth()}
            >
              <RefreshCw
                className={cn(
                  "size-3.5",
                  isCheckingHealth && "animate-spin",
                )}
              />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isResetting}
              onClick={() => setConfirmResetOpen(true)}
            >
              {isResetting ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <RotateCcw className="size-3.5" />
              )}
              Ripristina demo
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-5 pb-12">
        {showStaleBanner ? (
          <section
            role="alert"
            aria-label="Stato dati demo"
            className="rounded-xl border border-warning/50 bg-warning/10 p-4 text-sm"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 size-4 shrink-0 text-warning"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold text-foreground">
                  {health.state === "missing"
                    ? "Scenario Demo HR non trovato"
                    : "Attenzione: dati demo modificati o di una prova precedente"}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {health.state === "missing"
                    ? "Lo scenario dimostrativo non è presente nel database. Caricalo prima di iniziare."
                    : "Sembra che una demo precedente non sia stata ripristinata oppure che la data del colloquio sia scaduta. Ripristina ora per partire da uno stato pulito."}
                </p>
                {health.reasons.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-foreground/90">
                    {health.reasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={isResetting}
                    onClick={() => void handleResetDemo()}
                  >
                    {isResetting ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="size-3.5" />
                    )}
                    {health.state === "missing"
                      ? "Carica scenario demo"
                      : "Ripristina prima di iniziare"}
                  </Button>
                  {health.state === "dirty" && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isResetting}
                      onClick={() => setDismissedWarning(true)}
                    >
                      Continua con i dati attuali
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </section>
        ) : health.state === "clean" ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-success/30 bg-success/10 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-foreground">
              <CheckCircle2
                className="size-4 shrink-0 text-success"
                aria-hidden="true"
              />
              <span>
                <strong>Dati demo puliti</strong> · pronti per iniziare una
                nuova presentazione.
              </span>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-foreground">
              <AlertTriangle
                className="size-4 shrink-0 text-warning"
                aria-hidden="true"
              />
              <span>
                Stai proseguendo con dati modificati ({health.reasons.length}{" "}
                {health.reasons.length === 1 ? "differenza" : "differenze"}).
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => setDismissedWarning(false)}
            >
              Dettagli
            </Button>
          </div>
        )}

        <section
          aria-label="Materiali di supporto"
          className="rounded-xl border bg-card p-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-foreground">
              <FileText className="size-3.5 text-primary" aria-hidden="true" />
              <span>CV di fantasia pronti per il test</span>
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
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            Tieni questa finestra accanto all&apos;applicazione. I pulsanti{" "}
            <strong>Apri nell&apos;app</strong> cambiano automaticamente il
            profilo POC quando serve e guidano la finestra principale senza
            aprire nuove schede.
          </p>
        </section>

        <div className="flex flex-col gap-5">
          {HR_DEMO_PHASES.map((phase) => (
            <section
              key={phase.id}
              aria-labelledby={`phase-${phase.id}`}
              className="flex flex-col gap-2.5"
            >
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="text-[11px]">
                    {phase.badge}
                  </Badge>
                  <h2
                    id={`phase-${phase.id}`}
                    className="font-display text-sm font-semibold text-heading"
                  >
                    {phase.title}
                  </h2>
                </div>
                <span className="text-xs text-muted-foreground">
                  {phase.duration}
                </span>
              </div>

              <div className="flex flex-col gap-2.5">
                {phase.steps.map((step) => {
                  const isDone = completedSteps.includes(step.id);
                  const isCurrent =
                    appPathname === step.href ||
                    (step.secondaryLink &&
                      appPathname === step.secondaryLink.href);
                  const isNavigating = navigatingStepId === step.id;

                  return (
                    <article
                      key={step.id}
                      className={cn(
                        "rounded-xl border bg-card p-3.5 transition-colors",
                        isCurrent && "border-primary/60 ring-1 ring-primary/20",
                        isDone && "opacity-75",
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="pt-0.5">
                          <Checkbox
                            checked={isDone}
                            onCheckedChange={() => toggleStep(step.id)}
                            aria-label={`Segna completato: ${step.title}`}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <h3
                              className={cn(
                                "text-sm font-semibold text-foreground",
                                isDone && "line-through text-muted-foreground",
                              )}
                            >
                              {step.title}
                            </h3>
                            <div className="flex flex-wrap items-center gap-1">
                              {isCurrent && (
                                <Badge
                                  variant="default"
                                  className="text-[10px]"
                                >
                                  In vista
                                </Badge>
                              )}
                              {step.persona ? (
                                <Badge
                                  variant="outline"
                                  className="gap-1 text-[10px]"
                                >
                                  <UserRound
                                    className="size-2.5"
                                    aria-hidden="true"
                                  />
                                  {step.persona.name} · {step.persona.roleLabel}
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="text-[10px]"
                                >
                                  Pagina pubblica
                                </Badge>
                              )}
                            </div>
                          </div>

                          <p className="mt-1.5 text-xs leading-relaxed text-foreground">
                            <span className="font-medium">Cosa fare:</span>{" "}
                            {step.doText}
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                            <span className="font-medium text-foreground/80">
                              Punto chiave HR:
                            </span>{" "}
                            {step.highlightText}
                          </p>

                          {step.copyPrompt && (
                            <div className="mt-2.5 rounded-lg border border-dashed bg-muted/40 p-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs italic leading-relaxed text-foreground">
                                  «{step.copyPrompt}»
                                </p>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="xs"
                                  className="shrink-0"
                                  onClick={() => void handleCopyPrompt(step)}
                                >
                                  {copiedStepId === step.id ? (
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

                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              size="xs"
                              variant={isCurrent ? "secondary" : "default"}
                              disabled={isNavigating || isResetting}
                              onClick={() =>
                                void navigateApp(
                                  step.id,
                                  step.href,
                                  step.persona,
                                )
                              }
                            >
                              {isNavigating ? (
                                <Loader2 className="size-3 animate-spin" />
                              ) : step.copyPrompt ? (
                                <Sparkles className="size-3" />
                              ) : (
                                <ArrowUpRight className="size-3" />
                              )}
                              {step.actionLabel}
                            </Button>

                            {step.secondaryLink && (
                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                disabled={
                                  navigatingStepId === `${step.id}-secondary` ||
                                  isResetting
                                }
                                onClick={() =>
                                  void navigateApp(
                                    `${step.id}-secondary`,
                                    step.secondaryLink!.href,
                                    step.persona,
                                  )
                                }
                              >
                                <ArrowUpRight className="size-3" />
                                {step.secondaryLink.label}
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        <footer className="rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-foreground">
                Demo conclusa?
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Ripristina i dati dimostrativi e azzera la checklist per
                iniziare subito un nuovo incontro.
              </p>
            </div>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isResetting}
              onClick={() => setConfirmResetOpen(true)}
            >
              {isResetting ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <RotateCcw className="size-3.5" />
              )}
              Ripristina e ricomincia
            </Button>
          </div>
        </footer>
      </main>
    </div>
  );
}
