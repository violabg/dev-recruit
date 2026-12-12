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
  DEMO_PERSONAS,
  HR_DEMO_IRENE_DOCX_PUBLIC,
  HR_DEMO_PHASES,
  HR_DEMO_SOFIA_PDF_PUBLIC,
  HR_DEMO_STORY,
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
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

const STORAGE_KEY = "dr-hr-demo-completed-steps";

/** Pages match on their path: the app window reports no query string. */
function samePage(a: string | null, b: string): boolean {
  return a !== null && a.split("?")[0] === b.split("?")[0];
}

type HighlightApi = {
  /** Highlight in the app window the control a label names; null clears. */
  show: (label: string | null) => void;
  /** Labels the app window reported as absent from the open page. */
  missing: ReadonlySet<string>;
};

const HighlightContext = createContext<HighlightApi | null>(null);

/** A «UI label»: bold, and with the app connected, hovering or focusing it
 * outlines the matching control in the app window. */
function UiLabel({ label }: { label: string }) {
  const api = useContext(HighlightContext);
  if (!api) {
    return <strong className="font-semibold text-foreground">{label}</strong>;
  }
  const missing = api.missing.has(label);
  return (
    <strong
      tabIndex={0}
      title={
        missing
          ? "Non è nella pagina aperta: forse serve il passo precedente"
          : "Evidenzia nell'app"
      }
      className={cn(
        "cursor-help rounded-sm font-semibold text-foreground underline decoration-dotted decoration-warning underline-offset-4 outline-none hover:bg-warning/15 focus-visible:bg-warning/15",
        missing && "decoration-muted-foreground text-muted-foreground",
      )}
      onMouseEnter={() => api.show(label)}
      onMouseLeave={() => api.show(null)}
      onFocus={() => api.show(label)}
      onBlur={() => api.show(null)}
    >
      {label}
    </strong>
  );
}

/** Renders the «UI labels» of a guide sentence in bold. */
function GuideText({ text }: { text: string }) {
  return text
    .split(/(«[^»]+»)/)
    .map((part, i) =>
      part.startsWith("«") ? (
        <UiLabel key={i} label={part.slice(1, -1)} />
      ) : (
        part
      ),
    );
}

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
  initialPersonaEmail = null,
}: {
  initialHealth: HrDemoHealth;
  initialPersonaEmail?: string | null;
}) {
  const [health, setHealth] = useState<HrDemoHealth>(initialHealth);
  const [startedClean, setStartedClean] = useState(
    initialHealth.state === "clean",
  );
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
  const [activePersonaEmail, setActivePersonaEmail] = useState<string | null>(
    initialPersonaEmail,
  );
  const [missingLabels, setMissingLabels] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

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
        // A new page: every label may be found again
        setMissingLabels(new Set());
      }
      if (msg.type === "disconnect") {
        appConnectedRef.current = false;
        setAppConnected(false);
        setAppPathname(null);
        setMissingLabels(new Set());
        // Probe in case another app tab is still open
        channel.postMessage({
          type: "ping",
          id: `recheck-${Date.now()}`,
        } satisfies DemoBridgeMessage);
      }
      if (msg.type === "highlight-result") {
        setMissingLabels((prev) => {
          if (prev.has(msg.label) === !msg.found) return prev;
          const next = new Set(prev);
          if (msg.found) next.delete(msg.label);
          else next.add(msg.label);
          return next;
        });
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
        if (nextHealth.state === "clean") {
          setStartedClean(true);
          setDismissedWarning(false);
        } else if (nextHealth.state === "missing") {
          setStartedClean(false);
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
          setActivePersonaEmail(persona.email);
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

  const showInApp = useCallback((label: string | null) => {
    const channel = channelRef.current;
    if (!channel || !appConnectedRef.current) return;
    channel.postMessage(
      (label
        ? { type: "highlight", label }
        : { type: "clear-highlight" }) satisfies DemoBridgeMessage,
    );
  }, []);
  const highlightApi = appConnected
    ? { show: showInApp, missing: missingLabels }
    : null;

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
      setStartedClean(result.health.state === "clean");
      setDismissedWarning(false);
      setActivePersonaEmail(DEMO_PERSONAS.anna.email);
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

  const completedCount = ALL_HR_DEMO_STEPS.filter((step) =>
    completedSteps.includes(step.id),
  ).length;
  const totalSteps = ALL_HR_DEMO_STEPS.length;
  const nextStepId = ALL_HR_DEMO_STEPS.find(
    (step) => !completedSteps.includes(step.id),
  )?.id;
  const showStaleBanner =
    health.state === "missing" ||
    (health.state === "dirty" && !startedClean && !dismissedWarning);

  return (
    <HighlightContext.Provider value={highlightApi}>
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
              <h1 className="font-display text-lg font-bold leading-tight text-heading truncate">
                Guida Demo HR
              </h1>
              <Badge variant="outline" className="text-xs">
                {completedCount}/{totalSteps}
              </Badge>
            </div>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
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
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {health.state === "missing"
                    ? "Lo scenario dimostrativo non è presente nel database. Caricalo prima di iniziare."
                    : "Sembra che una demo precedente non sia stata ripristinata oppure che la data del colloquio sia scaduta. Ripristina ora per partire da uno stato pulito."}
                </p>
                {health.reasons.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-foreground/90">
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
          <div className="flex items-center justify-between gap-2 rounded-xl border border-success/30 bg-success/10 px-3.5 py-2.5 text-sm">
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
        ) : startedClean ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/10 px-3.5 py-2.5 text-sm">
            <div className="flex items-center gap-2 text-foreground">
              <CheckCircle2
                className="size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span>
                <strong>Demo in corso</strong> · le modifiche restano nel
                database finché non usi Ripristina demo.
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setStartedClean(false);
                setDismissedWarning(false);
              }}
            >
              Dettagli
            </Button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-sm">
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
              size="sm"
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
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                <FileText
                  className="size-3.5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>CV di fantasia pronti per il test</span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Solo per provare l&apos;upload nella Parte 1 (Sofia Riva è già
                nel sistema).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <a
                href={HR_DEMO_SOFIA_PDF_PUBLIC}
                download
                className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-sm font-medium text-foreground transition-colors hover:bg-muted"
              >
                <Download className="size-3" aria-hidden="true" />
                Sofia Riva (PDF)
              </a>
              <a
                href={HR_DEMO_IRENE_DOCX_PUBLIC}
                download
                className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-sm font-medium text-foreground transition-colors hover:bg-muted"
              >
                <Download className="size-3" aria-hidden="true" />
                Irene Moretti (Word)
              </a>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="demo-how-to"
          className="rounded-xl border bg-card p-3.5 text-sm leading-relaxed"
        >
          <h2
            id="demo-how-to"
            className="font-display text-base font-semibold text-heading"
          >
            Come usare questa guida
          </h2>
          <p className="mt-1.5 text-foreground">{HR_DEMO_STORY}</p>
          <ol className="mt-2 list-decimal space-y-1 pl-4 text-muted-foreground">
            <li>
              Tieni questa finestra accanto all&apos;app e segui le schede
              dall&apos;alto: quella da fare adesso ha il badge{" "}
              <strong className="text-foreground">Prossimo</strong>.
            </li>
            <li>
              Clicca il pulsante blu della scheda: l&apos;app si apre sulla
              pagina giusta e con la persona giusta (indicata in alto a destra
              nella scheda). Non serve cambiare utente a mano.
            </li>
            <li>
              Esegui i passi numerati; le parole in{" "}
              <strong className="text-foreground">grassetto</strong> sono i
              pulsanti e i titoli che trovi sullo schermo. Passaci sopra con
              il mouse: nell&apos;app l&apos;elemento si illumina in arancione.
              Se resta grigio, non è nella pagina aperta.
            </li>
            <li>
              Quando vedi quanto scritto in{" "}
              <strong className="text-foreground">Fatto quando</strong>, spunta
              la casella e passa alla scheda successiva.
            </li>
          </ol>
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
                  <Badge variant="secondary" className="text-xs">
                    {phase.badge}
                  </Badge>
                  <h2
                    id={`phase-${phase.id}`}
                    className="font-display text-base font-semibold text-heading"
                  >
                    {phase.title}
                  </h2>
                </div>
                <span className="text-sm text-muted-foreground">
                  {phase.duration}
                </span>
              </div>

              <div className="flex flex-col gap-2.5">
                {phase.steps.map((step) => {
                  const isDone = completedSteps.includes(step.id);
                  const isNext = step.id === nextStepId;
                  const personaMatches =
                    step.persona === null ||
                    activePersonaEmail === null ||
                    activePersonaEmail.toLowerCase() ===
                      step.persona.email.toLowerCase();
                  const isCurrent =
                    isNext &&
                    !isDone &&
                    personaMatches &&
                    (samePage(appPathname, step.href) ||
                      (step.secondaryLink &&
                        samePage(appPathname, step.secondaryLink.href)));
                  const isNavigating = navigatingStepId === step.id;

                  return (
                    <article
                      key={step.id}
                      className={cn(
                        "rounded-xl border bg-card p-3.5 transition-colors",
                        (isCurrent || isNext) &&
                          "border-primary/60 ring-1 ring-primary/20",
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
                                "text-base font-semibold text-foreground",
                                isDone && "line-through text-muted-foreground",
                              )}
                            >
                              {step.title}
                            </h3>
                            <div className="flex flex-wrap items-center gap-1">
                              {isNext && !isCurrent && (
                                <Badge
                                  variant="default"
                                  className="text-xs"
                                >
                                  Prossimo
                                </Badge>
                              )}
                              {isCurrent && (
                                <Badge
                                  variant="default"
                                  className="text-xs"
                                >
                                  In vista
                                </Badge>
                              )}
                              {step.persona ? (
                                <Badge
                                  variant="outline"
                                  className="gap-1 text-xs"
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
                                  className="text-xs"
                                >
                                  Pagina pubblica
                                </Badge>
                              )}
                            </div>
                          </div>

                          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                            <GuideText text={step.context} />
                          </p>
                          <ol className="mt-2 list-decimal space-y-1 pl-4 text-sm leading-relaxed text-foreground marker:text-muted-foreground">
                            {step.actions.map((action) => (
                              <li key={action}>
                                <GuideText text={action} />
                              </li>
                            ))}
                          </ol>
                          <p className="mt-2 text-sm leading-relaxed text-foreground">
                            <span className="font-medium text-success">
                              Fatto quando:
                            </span>{" "}
                            <GuideText text={step.doneWhen} />
                          </p>
                          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                            <span className="font-medium text-foreground/80">
                              Da far notare:
                            </span>{" "}
                            {step.highlightText}
                          </p>

                          {step.copyPrompt && (
                            <div className="mt-2.5 rounded-lg border border-dashed bg-muted/40 p-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-sm italic leading-relaxed text-foreground">
                                  «{step.copyPrompt}»
                                </p>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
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
                              size="sm"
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
                                size="sm"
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
              <p className="text-base font-semibold text-foreground">
                Demo conclusa?
              </p>
              <p className="mt-0.5 text-sm text-muted-foreground">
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
    </HighlightContext.Provider>
  );
}
