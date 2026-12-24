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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { Toggle } from "@/components/ui/toggle";
import { Toolbar } from "@/components/ui/toolbar";
import { createLocalStorage, createPreference } from "@ui-sdk/core";
import { usePreference } from "@ui-sdk/react/preferences";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import {
  answerDemoExerciseAction,
  checkHrDemoHealthAction,
  openDemoCandidatePageAction,
  resetEvaluationDemoAction,
  resetHrDemoAction,
  switchDemoPersonaAction,
} from "@/lib/actions/demo";
import {
  createDemoBridgeChannel,
  DEMO_APP_WINDOW_NAME,
  DEMO_CANDIDATE_WINDOW_NAME,
  type DemoBridgeMessage,
} from "@/lib/demo/bridge";
import {
  ALL_HR_DEMO_STEPS,
  DEMO_PERSONAS,
  HR_DEMO_CHAPTERS,
  HR_DEMO_IRENE_DOCX_PUBLIC,
  HR_DEMO_SOFIA_PDF_PUBLIC,
  type DemoActionItem,
  type DemoChapter,
  type DemoStep,
  type HrDemoHealth,
} from "@/lib/demo/walkthrough";
import { cn } from "cn";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Loader2,
  MessageSquareText,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Undo2,
  UserRound,
} from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

const STORAGE_KEY = "dr-hr-demo-completed-steps-v2";

const demoAutoHighlightPref = createPreference({
  values: ["on", "off"] as const,
  defaultValue: "on",
  attribute: "data-demo-auto-highlight",
  storage: createLocalStorage("dr-hr-demo-auto-highlight"),
});

const demoShowNotesPref = createPreference({
  values: ["on", "off"] as const,
  defaultValue: "on",
  attribute: "data-demo-show-notes",
  storage: createLocalStorage("dr-hr-demo-show-notes"),
});

const noopSubscribe = () => () => {};

type HighlightApi = {
  /** Temporarily preview a label on hover/focus without losing the active highlight. */
  preview: (label: string) => void;
  /** Restore the active pinned/progressive highlight after hover/focus ends. */
  restore: () => void;
  /** Pin a specific label persistently until interacted or changed. */
  pin: (label: string, stepIndex?: number) => void;
  /** Labels the app window reported as currently absent from the open page. */
  missing: ReadonlySet<string>;
};

const HighlightContext = createContext<HighlightApi | null>(null);

/** A «UI label»: bold, and with the app connected, hovering or clicking it
 * illuminates the matching control in the app window. */
function UiLabel({ token }: { token: string }) {
  const api = useContext(HighlightContext);
  const [label] = token.split("|");
  if (!api) {
    return <strong className="font-semibold text-foreground">{label}</strong>;
  }
  const missing = api.missing.has(token);
  return (
    <button
      type="button"
      title={
        missing
          ? "Elemento non ancora visibile nell’app (si illumina appena compare)."
          : "Clicca o passa il mouse per evidenziare nell’app"
      }
      className={cn(
        "inline cursor-pointer rounded-sm px-0.5 font-semibold text-foreground underline decoration-dotted decoration-warning underline-offset-4 outline-none hover:bg-warning/15 focus-visible:bg-warning/15",
        missing && "decoration-muted-foreground/70",
      )}
      onClick={(e) => {
        e.stopPropagation();
        api.pin(token);
      }}
      onMouseEnter={() => api.preview(token)}
      onMouseLeave={() => api.restore()}
      onFocus={() => api.preview(token)}
      onBlur={() => api.restore()}
    >
      {label}
    </button>
  );
}

/** Renders the «UI labels» of a guide sentence as interactive triggers. */
function GuideText({ text }: { text: string }) {
  return text
    .split(/(«[^»]+»)/)
    .map((part, i) =>
      part.startsWith("«") ? (
        <UiLabel key={i} token={part.slice(1, -1)} />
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

function personaBadgeStyles(step: DemoStep) {
  if (!step.persona) {
    return {
      banner: "border-border bg-muted/60 text-foreground",
      pill: "bg-background text-muted-foreground border-border",
      icon: Globe,
      label: "Sito pubblico · Candidato",
    };
  }
  if (step.persona.tone === "owner") {
    return {
      banner: "border-primary/25 bg-primary/8 text-foreground",
      pill: "bg-primary/15 text-primary-ink border-primary/30",
      icon: UserRound,
      label: `${step.persona.name} · ${step.persona.roleLabel}`,
    };
  }
  return {
    banner: "border-success/30 bg-success/10 text-foreground",
    pill: "bg-success/15 text-success border-success/30",
    icon: UserRound,
    label: `${step.persona.name} · ${step.persona.roleLabel}`,
  };
}

function firstOpenStepId(chapter: DemoChapter, completed: string[]): string {
  return (
    chapter.steps.find((s) => !completed.includes(s.id))?.id ??
    chapter.steps[0].id
  );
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

  // Hydrate completed steps safely from localStorage
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [storedSteps, setStoredSteps] = useState(readStoredSteps);
  const completedSteps = hydrated ? storedSteps : [];

  // Active chapter, active step inside that chapter, and progressive action cursor
  const [activeChapterId, setActiveChapterId] = useState<string>(
    HR_DEMO_CHAPTERS[0].id,
  );
  const [activeStepId, setActiveStepId] = useState<string>(
    HR_DEMO_CHAPTERS[0].steps[0].id,
  );
  const [activeActionIndex, setActiveActionIndex] = useState<number>(0);
  const [completedActionsByStep, setCompletedActionsByStep] = useState<
    Record<string, number[]>
  >({});

  // Guide controls persisted via @ui-sdk/core createPreference
  const { value: autoHighlightVal } = usePreference(demoAutoHighlightPref);
  const { value: showNotesVal } = usePreference(demoShowNotesPref);
  const autoHighlight = autoHighlightVal === "on";
  const showNotes = showNotesVal === "on";
  const setAutoHighlight = useCallback(
    (next: boolean) => {
      demoAutoHighlightPref.set(next ? "on" : "off", { reason: "toggle-press" });
    },
    [],
  );
  const setShowNotes = useCallback(
    (next: boolean) => {
      demoShowNotesPref.set(next ? "on" : "off", { reason: "toggle-press" });
    },
    [],
  );
  const [autoDrivingStepId, setAutoDrivingStepId] = useState<string | null>(
    null,
  );
  const [didAutoDriveStepId, setDidAutoDriveStepId] = useState<string | null>(
    null,
  );
  const [runningTool, setRunningTool] = useState<string | null>(null);
  const pendingActRef = useRef<{
    id: string;
    stepId: string;
    timeout: number;
  } | null>(null);

  // App connection state via BroadcastChannel
  const [appConnected, setAppConnected] = useState(false);
  const [appHref, setAppHref] = useState<string | null>(null);
  const [activePersonaEmail, setActivePersonaEmail] = useState<string | null>(
    initialPersonaEmail,
  );
  const [missingLabels, setMissingLabels] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [pinnedHighlight, setPinnedHighlight] = useState<string | null>(null);

  const channelRef = useRef<BroadcastChannel | null>(null);
  const appConnectedRef = useRef(false);
  const isResettingRef = useRef(false);
  const disconnectTimerRef = useRef<number | null>(null);
  const explicitPinRef = useRef<string | null>(null);
  const pendingNavigation = useRef<{
    step: DemoStep;
    href: string;
    timeout: number;
  } | null>(null);

  const activeChapter = useMemo(
    () =>
      HR_DEMO_CHAPTERS.find((c) => c.id === activeChapterId) ??
      HR_DEMO_CHAPTERS[0],
    [activeChapterId],
  );
  const activeStep = useMemo(
    () =>
      activeChapter.steps.find((s) => s.id === activeStepId) ??
      activeChapter.steps[0],
    [activeChapter, activeStepId],
  );

  const activeChapterRef = useRef(activeChapter);
  const activeStepRef = useRef(activeStep);
  const activeActionIndexRef = useRef(activeActionIndex);
  const autoHighlightRef = useRef(autoHighlight);
  const activePersonaEmailRef = useRef(activePersonaEmail);
  const completedActionsByStepRef = useRef(completedActionsByStep);
  useEffect(() => {
    activeChapterRef.current = activeChapter;
  }, [activeChapter]);
  useEffect(() => {
    activeStepRef.current = activeStep;
  }, [activeStep]);
  useEffect(() => {
    activeActionIndexRef.current = activeActionIndex;
  }, [activeActionIndex]);
  useEffect(() => {
    autoHighlightRef.current = autoHighlight;
  }, [autoHighlight]);
  useEffect(() => {
    activePersonaEmailRef.current = activePersonaEmail;
  }, [activePersonaEmail]);
  useEffect(() => {
    completedActionsByStepRef.current = completedActionsByStep;
  }, [completedActionsByStep]);
  useEffect(() => {
    isResettingRef.current = isResetting;
  }, [isResetting]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(storedSteps));
    } catch {
      // Ignore storage quota / private mode failures.
    }
  }, [storedSteps]);

  const sendHighlight = useCallback(
    (label: string | null, stepIndex?: number, persistent = false) => {
      const channel = channelRef.current;
      if (!channel || !appConnectedRef.current) return;
      channel.postMessage(
        (label
          ? { type: "highlight", label, stepIndex, persistent }
          : { type: "clear-highlight" }) satisfies DemoBridgeMessage,
      );
    },
    [],
  );

  const isStepOnScreen = useCallback(
    (step: DemoStep, href = appHref, personaEmail = activePersonaEmail) => {
      const personaMatches =
        step.persona === null ||
        personaEmail === null ||
        personaEmail.toLowerCase() === step.persona.email.toLowerCase();
      if (!personaMatches || !href) return false;
      const pathname = href.split("?")[0];
      if (
        href === step.href ||
        href === step.secondaryLink?.href ||
        pathname === step.href.split("?")[0]
      ) {
        return true;
      }
      return Boolean(
        step.matchPaths?.some(
          (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
        ),
      );
    },
    [appHref, activePersonaEmail],
  );

  const isStepOnScreenRef = useRef(isStepOnScreen);
  useEffect(() => {
    isStepOnScreenRef.current = isStepOnScreen;
  }, [isStepOnScreen]);

  // Trigger progressive auto-highlight whenever active step, action index,
  // page location, or autoHighlight changes — only when the app is on this step.
  const triggerProgressiveHighlight = useCallback(
    (step: DemoStep, actionIdx: number, force = false) => {
      if (!autoHighlightRef.current || !appConnectedRef.current) return;
      if (
        !force &&
        !isStepOnScreenRef.current(step, undefined, activePersonaEmailRef.current)
      ) {
        setPinnedHighlight(null);
        sendHighlight(null);
        return;
      }
      const action = step.actions[actionIdx];
      if (!action?.highlight) {
        setPinnedHighlight(null);
        sendHighlight(null);
        return;
      }
      setPinnedHighlight(action.highlight);
      sendHighlight(action.highlight, actionIdx + 1, true);
    },
    [sendHighlight],
  );

  /** Ticks an action and moves the guide to the next one of the step. */
  const completeAction = useCallback((step: DemoStep, index: number) => {
    explicitPinRef.current = null;
    setCompletedActionsByStep((prev) => {
      const done = prev[step.id] ?? [];
      if (done.includes(index)) return prev;
      const next = { ...prev, [step.id]: [...done, index] };
      completedActionsByStepRef.current = next;
      return next;
    });
    if (index + 1 < step.actions.length) setActiveActionIndex(index + 1);
    else setPinnedHighlight(null);
  }, []);

  useEffect(() => {
    const channel = createDemoBridgeChannel();
    if (!channel) return;
    channelRef.current = channel;

    const onMessage = (event: MessageEvent<DemoBridgeMessage>) => {
      const msg = event.data;
      if (!msg || typeof msg !== "object") return;

      if (msg.type === "pong" || msg.type === "location") {
        if (disconnectTimerRef.current !== null) {
          window.clearTimeout(disconnectTimerRef.current);
          disconnectTimerRef.current = null;
        }
        appConnectedRef.current = true;
        setAppConnected(true);
        const href = msg.pathname + (msg.search ?? "");
        setAppHref(href);
        const nextPersona =
          typeof msg.personaEmail === "string" && msg.personaEmail.length > 0
            ? msg.personaEmail
            : activePersonaEmailRef.current;
        if (
          typeof msg.personaEmail === "string" &&
          msg.personaEmail.length > 0
        ) {
          activePersonaEmailRef.current = msg.personaEmail;
          setActivePersonaEmail(msg.personaEmail);
        }
        setMissingLabels(new Set());

        const pending = pendingNavigation.current;
        if (pending && (pending.href === href || msg.pathname === pending.href.split("?")[0])) {
          window.clearTimeout(pending.timeout);
          pendingNavigation.current = null;
          setNavigatingStepId(null);
          // Re-fire progressive highlight now that the target page is ready
          window.setTimeout(() => {
            triggerProgressiveHighlight(
              activeStepRef.current,
              activeActionIndexRef.current,
              true,
            );
          }, 220);
        } else {
          // If the presenter finished every action of the current step and the
          // app moved onto the next step's page, advance the guide automatically.
          const currentStep = activeStepRef.current;
          const chapter = activeChapterRef.current;
          const doneForCurrent =
            completedActionsByStepRef.current[currentStep.id] ?? [];
          const allDoneForCurrent =
            currentStep.actions.length > 0 &&
            currentStep.actions.every((_, idx) => doneForCurrent.includes(idx));
          const currentStepIdx = chapter.steps.findIndex(
            (s) => s.id === currentStep.id,
          );
          const nextStep =
            currentStepIdx >= 0 ? chapter.steps[currentStepIdx + 1] : undefined;

          if (
            msg.type === "location" &&
            allDoneForCurrent &&
            !isStepOnScreenRef.current(currentStep, href, nextPersona) &&
            nextStep &&
            isStepOnScreenRef.current(nextStep, href, nextPersona)
          ) {
            setStoredSteps((prev) =>
              prev.includes(currentStep.id) ? prev : [...prev, currentStep.id],
            );
            activeStepRef.current = nextStep;
            activeActionIndexRef.current = 0;
            explicitPinRef.current = null;
            setActiveStepId(nextStep.id);
            setActiveActionIndex(0);
            setDidAutoDriveStepId(null);
            setPinnedHighlight(null);
            if (autoHighlightRef.current) {
              window.setTimeout(() => {
                triggerProgressiveHighlight(nextStep, 0, true);
              }, 220);
            }
          } else if (autoHighlightRef.current) {
            window.setTimeout(() => {
              triggerProgressiveHighlight(
                activeStepRef.current,
                activeActionIndexRef.current,
                isStepOnScreenRef.current(
                  activeStepRef.current,
                  href,
                  nextPersona,
                ),
              );
            }, 220);
          }
        }
      }

      if (msg.type === "disconnect") {
        const markDisconnected = () => {
          disconnectTimerRef.current = null;
          appConnectedRef.current = false;
          setAppConnected(false);
          setAppHref(null);
          setMissingLabels(new Set());
          channel.postMessage({
            type: "ping",
            id: `recheck-${Date.now()}`,
          } satisfies DemoBridgeMessage);
        };

        if (pendingNavigation.current !== null || isResettingRef.current) {
          if (disconnectTimerRef.current !== null) {
            window.clearTimeout(disconnectTimerRef.current);
          }
          disconnectTimerRef.current = window.setTimeout(
            markDisconnected,
            2500,
          );
        } else {
          markDisconnected();
        }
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

      if (msg.type === "act-result") {
        const pending = pendingActRef.current;
        if (pending && pending.id === msg.id) {
          window.clearTimeout(pending.timeout);
          pendingActRef.current = null;
          setAutoDrivingStepId(null);
          if (msg.ok) {
            setDidAutoDriveStepId(pending.stepId);
            toast.success("Passo eseguito nell’app");
            window.setTimeout(() => {
              if (!explicitPinRef.current) {
                triggerProgressiveHighlight(
                  activeStepRef.current,
                  activeActionIndexRef.current,
                );
              }
            }, 150);
          } else {
            toast.error(msg.error ?? "Impossibile eseguire il passo nell’app");
          }
        }
      }

      if (msg.type === "target-interacted") {
        const step = activeStepRef.current;
        const currentIdx = activeActionIndexRef.current;
        const currentAction = step.actions[currentIdx];
        if (currentAction?.highlight === msg.label) {
          completeAction(step, currentIdx);
        }
      }
    };

    channel.addEventListener("message", onMessage);
    channel.postMessage({
      type: "ping",
      id: `init-${Date.now()}`,
    } satisfies DemoBridgeMessage);

    return () => {
      window.clearTimeout(pendingNavigation.current?.timeout);
      pendingNavigation.current = null;
      window.clearTimeout(pendingActRef.current?.timeout);
      pendingActRef.current = null;
      if (disconnectTimerRef.current !== null) {
        window.clearTimeout(disconnectTimerRef.current);
        disconnectTimerRef.current = null;
      }
      channel.removeEventListener("message", onMessage);
      channel.close();
      if (channelRef.current === channel) {
        channelRef.current = null;
      }
    };
  }, [triggerProgressiveHighlight, completeAction]);

  // Keep progressive highlight synced when activeStep / activeActionIndex / autoHighlight changes
  useEffect(() => {
    if (!appConnected) return;
    if (!autoHighlight) {
      sendHighlight(null);
      return;
    }
    const timer = window.setTimeout(() => {
      triggerProgressiveHighlight(activeStep, activeActionIndex);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [
    appConnected,
    autoHighlight,
    activeStep,
    activeActionIndex,
    sendHighlight,
    triggerProgressiveHighlight,
  ]);

  const refreshHealth = useCallback(async () => {
    setIsCheckingHealth(true);
    try {
      const result = await checkHrDemoHealthAction();
      if (result.success) {
        const nextHealth: HrDemoHealth = {
          state: result.state,
          reasons: result.reasons,
          notice: result.notice,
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

  useEffect(() => {
    const onFocus = () => {
      void refreshHealth();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refreshHealth]);

  const selectChapter = (chapter: DemoChapter) => {
    setActiveChapterId(chapter.id);
    const nextStepId = firstOpenStepId(chapter, completedSteps);
    setActiveStepId(nextStepId);
    setActiveActionIndex(0);
    setDidAutoDriveStepId(null);
    explicitPinRef.current = null;
    setPinnedHighlight(null);
  };

  const selectStep = useCallback((step: DemoStep) => {
    setActiveStepId(step.id);
    setActiveActionIndex(0);
    setDidAutoDriveStepId(null);
    explicitPinRef.current = null;
    setPinnedHighlight(null);
  }, []);

  const navigateApp = async (step: DemoStep, href = step.href) => {
    const targetActionIndex =
      href === step.secondaryLink?.href && step.actions.length > 1 ? 1 : 0;
    setActiveStepId(step.id);
    activeActionIndexRef.current = targetActionIndex;
    setActiveActionIndex(targetActionIndex);
    if (targetActionIndex === 1) {
      setCompletedActionsByStep((prev) => {
        const done = prev[step.id] ?? [];
        if (done.includes(0)) return prev;
        const next = { ...prev, [step.id]: [...done, 0] };
        completedActionsByStepRef.current = next;
        return next;
      });
    }
    explicitPinRef.current = null;
    setNavigatingStepId(step.id);
    try {
      if (step.persona) {
        const switched = await switchDemoPersonaAction(step.persona.email);
        if (!switched.success) {
          toast.error(switched.error);
          return;
        }
        activePersonaEmailRef.current = step.persona.email;
        setActivePersonaEmail(step.persona.email);
      }

      const channel = channelRef.current;
      if (channel && appConnectedRef.current) {
        channel.postMessage({
          type: "navigate",
          href,
          hardReload: true,
        } satisfies DemoBridgeMessage);
      } else {
        const win = window.open(href, DEMO_APP_WINDOW_NAME);
        if (!win) {
          toast.error("Consenti i popup e riprova ad aprire l’app.");
          return;
        }
        win.focus();
        if (!channel) return;
      }

      pendingNavigation.current = {
        step,
        href,
        timeout: window.setTimeout(() => {
          pendingNavigation.current = null;
          setNavigatingStepId(null);
          toast.error(
            "Pagina non confermata. Controlla la finestra dell’app e riprova.",
          );
        }, 15000),
      };
    } finally {
      if (!pendingNavigation.current) setNavigatingStepId(null);
    }
  };

  const previewHighlight = useCallback(
    (label: string) => {
      const currentIdx = activeActionIndexRef.current;
      const currentAction = activeStepRef.current.actions[currentIdx];
      if (
        currentAction?.highlight === label &&
        autoHighlightRef.current &&
        isStepOnScreenRef.current(
          activeStepRef.current,
          undefined,
          activePersonaEmailRef.current,
        )
      ) {
        sendHighlight(label, currentIdx + 1, true);
      } else {
        sendHighlight(label, undefined, false);
      }
    },
    [sendHighlight],
  );

  const restoreHighlight = useCallback(() => {
    if (explicitPinRef.current) {
      sendHighlight(explicitPinRef.current, undefined, true);
      return;
    }
    if (autoHighlightRef.current) {
      triggerProgressiveHighlight(
        activeStepRef.current,
        activeActionIndexRef.current,
      );
      return;
    }
    sendHighlight(null);
  }, [sendHighlight, triggerProgressiveHighlight]);

  const pinHighlight = useCallback(
    (label: string, stepIndex?: number) => {
      const currentIdx = activeActionIndexRef.current;
      const currentAction = activeStepRef.current.actions[currentIdx];
      if (currentAction?.highlight === label) {
        explicitPinRef.current = null;
        setPinnedHighlight(label);
        sendHighlight(label, stepIndex ?? currentIdx + 1, true);
      } else {
        explicitPinRef.current = label;
        setPinnedHighlight(label);
        sendHighlight(label, stepIndex, true);
      }
    },
    [sendHighlight],
  );

  const highlightApi = useMemo<HighlightApi | null>(
    () =>
      appConnected
        ? {
            preview: previewHighlight,
            restore: restoreHighlight,
            pin: pinHighlight,
            missing: missingLabels,
          }
        : null,
    [appConnected, previewHighlight, restoreHighlight, pinHighlight, missingLabels],
  );

  const handleResetDemo = useCallback(async () => {
    isResettingRef.current = true;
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
      activePersonaEmailRef.current = DEMO_PERSONAS.anna.email;
      setActivePersonaEmail(DEMO_PERSONAS.anna.email);
      setStoredSteps([]);
      setCompletedActionsByStep({});
      completedActionsByStepRef.current = {};
      setActiveChapterId(HR_DEMO_CHAPTERS[0].id);
      setActiveStepId(HR_DEMO_CHAPTERS[0].steps[0].id);
      setActiveActionIndex(0);
      setDidAutoDriveStepId(null);
      explicitPinRef.current = null;
      setPinnedHighlight(null);
      window.scrollTo?.({ top: 0, behavior: "smooth" });

      const channel = channelRef.current;
      if (channel && appConnectedRef.current) {
        channel.postMessage({
          type: "refresh",
          fallbackHref: "/dashboard/positions/hr-demo-backend",
        } satisfies DemoBridgeMessage);
      }

      toast.success(
        "Scenario Demo HR ripristinato (incluse bozza e posizioni). Profilo riportato su Anna Conti.",
      );
    } finally {
      isResettingRef.current = false;
      setIsResetting(false);
    }
  }, []);

  /** Resets one chapter's data and progress: the other chapters go on. */
  const handleResetChapter = async (chapter: DemoChapter) => {
    isResettingRef.current = true;
    setIsResetting(true);
    try {
      const result = await resetEvaluationDemoAction();
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setHealth(result.health);
      const stepIds = new Set(chapter.steps.map((step) => step.id));
      setStoredSteps((prev) => prev.filter((id) => !stepIds.has(id)));
      setCompletedActionsByStep((prev) => {
        const next = Object.fromEntries(
          Object.entries(prev).filter(([id]) => !stepIds.has(id)),
        );
        completedActionsByStepRef.current = next;
        return next;
      });
      selectStep(chapter.steps[0]);
      channelRef.current?.postMessage({
        type: "refresh",
      } satisfies DemoBridgeMessage);
      toast.success("Capitolo ripristinato. Gli altri dati demo non cambiano.");
    } finally {
      isResettingRef.current = false;
      setIsResetting(false);
    }
  };

  /** Does what the candidate would do: shows their page or delivers the prepared answers. */
  const runTool = async (
    step: DemoStep,
    index: number,
    tool: NonNullable<DemoActionItem["tool"]>,
  ) => {
    setRunningTool(tool.kind);
    try {
      if (tool.kind === "candidatePage") {
        const page = await openDemoCandidatePageAction();
        if (!page.success) {
          toast.error(page.error);
          return;
        }
        const win = window.open(page.path, DEMO_CANDIDATE_WINDOW_NAME);
        if (!win) {
          toast.error("Consenti i popup e riprova ad aprire la pagina.");
          return;
        }
        win.focus();
      } else {
        const answered = await answerDemoExerciseAction();
        if (!answered.success) {
          toast.error(answered.error);
          return;
        }
        // The app and the candidate's page both show the delivered exercise
        channelRef.current?.postMessage({
          type: "refresh",
        } satisfies DemoBridgeMessage);
        toast.success("Risposte consegnate");
      }
      completeAction(step, index);
    } finally {
      setRunningTool(null);
    }
  };

  const toggleStepDone = (stepId: string) => {
    setStoredSteps((prev) =>
      prev.includes(stepId)
        ? prev.filter((id) => id !== stepId)
        : [...prev, stepId],
    );
  };

  const completeActiveAndAdvance = () => {
    const step = activeStep;
    setStoredSteps((prev) =>
      prev.includes(step.id) ? prev : [...prev, step.id],
    );
    const chapterSteps = activeChapter.steps;
    const currentIndex = chapterSteps.findIndex((s) => s.id === step.id);
    if (currentIndex >= 0 && currentIndex + 1 < chapterSteps.length) {
      selectStep(chapterSteps[currentIndex + 1]);
      return;
    }
    const chapterIndex = HR_DEMO_CHAPTERS.findIndex(
      (c) => c.id === activeChapter.id,
    );
    if (chapterIndex >= 0 && chapterIndex + 1 < HR_DEMO_CHAPTERS.length) {
      selectChapter(HR_DEMO_CHAPTERS[chapterIndex + 1]);
    } else {
      sendHighlight(null);
      toast.success("Tutti i capitoli della demo completati!");
    }
  };

  const handleAutoDrive = useCallback((step: DemoStep) => {
    if (!step.autoDrive) return;
    const channel = channelRef.current;
    if (!channel || !appConnectedRef.current) {
      toast.error("Apri prima la pagina nell’app per eseguire il passo.");
      return;
    }
    const id = `act-${Date.now()}`;
    window.clearTimeout(pendingActRef.current?.timeout);
    setAutoDrivingStepId(step.id);
    const timeout = window.setTimeout(() => {
      if (pendingActRef.current?.id === id) {
        pendingActRef.current = null;
        setAutoDrivingStepId(null);
        toast.error("Nessuna risposta dalla finestra dell’app.");
      }
    }, 10000);
    pendingActRef.current = { id, stepId: step.id, timeout };
    channel.postMessage({
      type: "act",
      id,
      mode: step.autoDrive.mode ?? "act",
      summary: step.autoDrive.label,
      steps: step.autoDrive.steps,
    } satisfies DemoBridgeMessage);
  }, []);

  const handleUndoAutoDrive = useCallback(() => {
    const channel = channelRef.current;
    if (!channel || !appConnectedRef.current) return;
    channel.postMessage({ type: "undo-demo" } satisfies DemoBridgeMessage);
    setDidAutoDriveStepId(null);
    toast.success("Modifiche demo annullate nell’app");
  }, []);

  const stepByDelta = useCallback(
    (delta: 1 | -1) => {
      const steps = activeChapter.steps;
      const idx = steps.findIndex((s) => s.id === activeStep.id);
      const next = steps[idx + delta];
      if (next) {
        selectStep(next);
      }
    },
    [activeChapter.steps, activeStep.id, selectStep],
  );

  useShortcut("alt+arrowright", () => stepByDelta(1), {
    description: "Tappa successiva della demo",
  });
  useShortcut("alt+arrowleft", () => stepByDelta(-1), {
    description: "Tappa precedente della demo",
  });
  useShortcut("alt+h", () => setAutoHighlight(!autoHighlight), {
    description: "Attiva o spegni la guida visiva",
  });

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
                Le quattro posizioni Demo HR (inclusa la bozza Frontend Engineer), le
                loro fasi e le candidature di esempio verranno riportate allo
                stato iniziale. Il profilo attivo tornerà su Anna Conti. Gli
                altri dati nel database non vengono toccati.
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
                  {navigatingStepId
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
                  disabled={isResetting || navigatingStepId !== null}
                  onClick={() => setConfirmResetOpen(true)}
                >
                  {isResetting ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="size-3.5" />
                  )}
                  Ripristina
                </Button>
              </div>
            </div>

            <Toolbar
              aria-label="Preferenze guida demo"
              className="flex flex-wrap items-center gap-1.5 border-0 bg-transparent p-0"
            >
              <Toggle
                pressed={autoHighlight}
                onPressedChange={setAutoHighlight}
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
                onPressedChange={setShowNotes}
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

        <main className="mx-auto flex max-w-2xl flex-col gap-4 px-3.5 py-4 pb-12">
          {showStaleBanner ? (
            <section
              role="alert"
              aria-label="Stato dati demo"
              className="rounded-xl border border-warning/50 bg-warning/10 p-3.5 text-sm"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 size-4 shrink-0 text-warning"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold text-foreground">
                    {health.state === "missing"
                      ? "Scenario Demo HR da aggiornare"
                      : "Dati demo modificati da una prova precedente"}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {health.state === "missing"
                      ? "Carica o ripristina lo scenario per avere tutte e 4 le posizioni demo (inclusa la bozza del Cap. 1)."
                      : "Ripristina prima di una nuova presentazione, oppure continua con i dati attuali."}
                  </p>
                  {health.reasons.length > 0 && (
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-foreground/90">
                      {health.reasons.map((reason) => (
                        <li key={reason}>{reason}</li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={isResetting || navigatingStepId !== null}
                      onClick={() => setConfirmResetOpen(true)}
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
                        disabled={isResetting || navigatingStepId !== null}
                        onClick={() => setDismissedWarning(true)}
                      >
                        Continua comunque
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </section>
          ) : health.state === "clean" ? (
            <div className="flex items-center gap-2 rounded-xl border border-success/30 bg-success/10 px-3 py-2 text-xs text-foreground">
              <CheckCircle2
                className="size-4 shrink-0 text-success"
                aria-hidden="true"
              />
              <span>
                <strong>Dati pronti</strong> · puoi iniziare da qualsiasi capitolo
                in autonomia.
              </span>
            </div>
          ) : startedClean ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-foreground">
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className="size-3.5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>
                  <strong>Demo in corso</strong> · usa Ripristina per tornare allo
                  stato iniziale.
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => {
                  setStartedClean(false);
                  setDismissedWarning(false);
                }}
              >
                Dettagli
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-foreground">
              <div className="flex items-center gap-2">
                <AlertTriangle
                  className="size-3.5 shrink-0 text-warning"
                  aria-hidden="true"
                />
                <span>
                  Dati modificati ({health.reasons.length}{" "}
                  {health.reasons.length === 1 ? "differenza" : "differenze"}).
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setDismissedWarning(false)}
              >
                Dettagli
              </Button>
            </div>
          )}

          {/* Independent Chapter Selector Tabs */}
          <Tabs
            value={activeChapter.id}
            onValueChange={(nextId) => {
              const targetChapter = HR_DEMO_CHAPTERS.find(
                (chapter) => chapter.id === nextId,
              );
              if (targetChapter) selectChapter(targetChapter);
            }}
          >
            <TabsList
              aria-label="Capitoli della demo"
              className="grid h-auto group-data-horizontal/tabs:h-auto w-full grid-cols-2 gap-2 bg-transparent p-0"
            >
              {HR_DEMO_CHAPTERS.map((chapter) => {
                const isSelected = chapter.id === activeChapter.id;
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

          {/* Active Chapter Header */}
          <section
            aria-labelledby={`chapter-${activeChapter.id}`}
            className="flex flex-col gap-3"
          >
            <div className="rounded-xl border bg-card px-3.5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="text-xs">
                    {activeChapter.badge}
                  </Badge>
                  <h2
                    id={`chapter-${activeChapter.id}`}
                    className="font-display text-base font-bold text-heading"
                  >
                    {activeChapter.title}
                  </h2>
                </div>
                <span className="text-xs text-muted-foreground">
                  {activeChapter.duration} · {activeChapter.rolesSummary}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {activeChapter.summary}
              </p>
              {activeChapter.ownReset && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  disabled={isResetting || navigatingStepId !== null}
                  onClick={() => void handleResetChapter(activeChapter)}
                >
                  {isResetting ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="size-3.5" />
                  )}
                  Ripristina solo questo capitolo
                </Button>
              )}
            </div>

            {activeChapter.showDownloads && (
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

            {/* Accordion / Stepper of steps inside the active chapter */}
            <div className="flex flex-col gap-2">
              {activeChapter.steps.map((step, stepIdx) => {
                const isExpanded = step.id === activeStep.id;
                const isDone = completedSteps.includes(step.id);
                const onScreen = isStepOnScreen(step);
                const isNavigating = navigatingStepId === step.id;
                const role = personaBadgeStyles(step);
                const RoleIcon = role.icon;
                const doneActions = completedActionsByStep[step.id] ?? [];
                const allActionsDone =
                  step.actions.length > 0 &&
                  step.actions.every((_, idx) => doneActions.includes(idx));

                if (!isExpanded) {
                  return (
                    <div
                      key={step.id}
                      className={cn(
                        "flex items-center gap-2.5 rounded-xl border bg-card px-3 py-2.5 transition-colors hover:bg-muted/40",
                        isDone && "opacity-75",
                      )}
                    >
                      <Checkbox
                        checked={isDone}
                        onCheckedChange={() => toggleStepDone(step.id)}
                        aria-label={`Segna completato: ${step.title}`}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => selectStep(step)}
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
                            {role.label}
                          </span>
                        </div>
                        <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                      </Button>
                    </div>
                  );
                }

                return (
                  <article
                    key={step.id}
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
                        onCheckedChange={() => toggleStepDone(step.id)}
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
                              disabled={navigatingStepId !== null || isResetting}
                              onClick={() => void navigateApp(step)}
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
                            disabled={navigatingStepId !== null || isResetting}
                            onClick={() => void navigateApp(step)}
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
                            disabled={navigatingStepId !== null || isResetting}
                            onClick={() =>
                              void navigateApp(step, step.secondaryLink?.href)
                            }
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
                              disabled={
                                autoDrivingStepId !== null || isResetting
                              }
                              onClick={() => handleAutoDrive(step)}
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
                                  onClick={handleUndoAutoDrive}
                                >
                                  <Undo2 className="size-3.5" />
                                  Annulla
                                </Button>
                              )}
                          </>
                        )}
                      </div>

                      {/* Progressive Interactive Actions */}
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

                          const activateAction = () => {
                            explicitPinRef.current = null;
                            setActiveActionIndex(idx);
                            if (action.highlight && appConnected) {
                              pinHighlight(action.highlight, idx + 1);
                            }
                          };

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
                                    disabled={
                                      runningTool !== null || isResetting
                                    }
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      if (action.tool)
                                        void runTool(step, idx, action.tool);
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

                      <p className="text-xs leading-relaxed text-foreground">
                        <span className="font-semibold text-success">
                          Fatto quando:
                        </span>{" "}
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
                          onClick={completeActiveAndAdvance}
                        >
                          {stepIdx + 1 < activeChapter.steps.length
                            ? "Tappa completata · Prossima"
                            : "Capitolo completato · Avanti"}
                          <ArrowRight className="ml-1 size-3.5" />
                        </Button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <footer className="rounded-xl border bg-card px-3.5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-foreground">
                  Fine presentazione?
                </p>
                <p className="text-xs text-muted-foreground">
                  Ripristina le 4 posizioni demo e azzera la checklist.
                </p>
              </div>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={isResetting || navigatingStepId !== null}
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
