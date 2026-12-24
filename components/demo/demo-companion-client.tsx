"use client";

import { DemoActiveStep } from "@/components/demo/demo-active-step";
import { DemoChapterIntro } from "@/components/demo/demo-chapter-intro";
import { DemoChapterTabs } from "@/components/demo/demo-chapter-tabs";
import { DemoHeader } from "@/components/demo/demo-header";
import { DemoHealthBanner } from "@/components/demo/demo-health-banner";
import { DemoResetButton } from "@/components/demo/demo-reset-button";
import { DemoStepActions } from "@/components/demo/demo-step-actions";
import { DemoStepRow } from "@/components/demo/demo-step-row";
import {
  HighlightContext,
  type HighlightApi,
} from "@/components/demo/guide-text";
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
import { toast } from "@/components/ui/toast";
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
  type DemoActionItem,
  type DemoChapter,
  type DemoStep,
  type HrDemoHealth,
} from "@/lib/demo/walkthrough";
import {
  useCallback,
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
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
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
  const setAutoHighlight = useCallback((next: boolean) => {
    demoAutoHighlightPref.set(next ? "on" : "off", { reason: "toggle-press" });
  }, []);
  const setShowNotes = useCallback((next: boolean) => {
    demoShowNotesPref.set(next ? "on" : "off", { reason: "toggle-press" });
  }, []);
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
        !isStepOnScreenRef.current(
          step,
          undefined,
          activePersonaEmailRef.current,
        )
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
        if (
          pending &&
          (pending.href === href || msg.pathname === pending.href.split("?")[0])
        ) {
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
    [
      appConnected,
      previewHighlight,
      restoreHighlight,
      pinHighlight,
      missingLabels,
    ],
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
  const isNavigating = navigatingStepId !== null;

  const activateAction = (action: DemoActionItem, idx: number) => {
    explicitPinRef.current = null;
    setActiveActionIndex(idx);
    if (action.highlight && appConnected) {
      pinHighlight(action.highlight, idx + 1);
    }
  };

  return (
    <HighlightContext.Provider value={highlightApi}>
      <div className="min-h-dvh bg-background text-foreground">
        <AlertDialog open={confirmResetOpen} onOpenChange={setConfirmResetOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                Ripristinare i dati della demo?
              </AlertDialogTitle>
              <AlertDialogDescription>
                Le quattro posizioni Demo HR (inclusa la bozza Frontend
                Engineer), le loro fasi e le candidature di esempio verranno
                riportate allo stato iniziale. Il profilo attivo tornerà su Anna
                Conti. Gli altri dati nel database non vengono toccati.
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

        <DemoHeader
          completedCount={completedCount}
          totalSteps={totalSteps}
          appConnected={appConnected}
          isNavigating={isNavigating}
          isCheckingHealth={isCheckingHealth}
          isResetting={isResetting}
          autoHighlight={autoHighlight}
          showNotes={showNotes}
          onCheckHealth={() => void refreshHealth()}
          onReset={() => setConfirmResetOpen(true)}
          onAutoHighlightChange={setAutoHighlight}
          onShowNotesChange={setShowNotes}
        />

        <main className="mx-auto flex max-w-2xl flex-col gap-4 px-3.5 py-4 pb-12">
          <DemoHealthBanner
            health={health}
            startedClean={startedClean}
            dismissed={dismissedWarning}
            isResetting={isResetting}
            isNavigating={isNavigating}
            onReset={() => setConfirmResetOpen(true)}
            onDismiss={() => setDismissedWarning(true)}
            onShowDetails={() => {
              setStartedClean(false);
              setDismissedWarning(false);
            }}
          />

          {/* Independent Chapter Selector Tabs */}
          <DemoChapterTabs
            activeChapterId={activeChapter.id}
            completedSteps={completedSteps}
            onSelect={selectChapter}
          />

          {/* Active Chapter Header */}
          <section
            aria-labelledby={`chapter-${activeChapter.id}`}
            className="flex flex-col gap-3"
          >
            <DemoChapterIntro
              chapter={activeChapter}
              isResetting={isResetting}
              isNavigating={isNavigating}
              onReset={() => void handleResetChapter(activeChapter)}
            />

            {/* Accordion / Stepper of steps inside the active chapter */}
            <div className="flex flex-col gap-2">
              {activeChapter.steps.map((step, stepIdx) => {
                const isExpanded = step.id === activeStep.id;
                const isDone = completedSteps.includes(step.id);
                const doneActions = completedActionsByStep[step.id] ?? [];
                const allActionsDone =
                  step.actions.length > 0 &&
                  step.actions.every((_, idx) => doneActions.includes(idx));

                if (!isExpanded) {
                  return (
                    <DemoStepRow
                      key={step.id}
                      step={step}
                      stepIdx={stepIdx}
                      isDone={isDone}
                      onToggleDone={() => toggleStepDone(step.id)}
                      onSelect={() => selectStep(step)}
                    />
                  );
                }

                return (
                  <DemoActiveStep
                    key={step.id}
                    step={step}
                    stepIdx={stepIdx}
                    stepCount={activeChapter.steps.length}
                    isDone={isDone}
                    allActionsDone={allActionsDone}
                    onScreen={isStepOnScreen(step)}
                    isNavigating={navigatingStepId === step.id}
                    navigationOff={isNavigating || isResetting}
                    appConnected={appConnected}
                    isResetting={isResetting}
                    autoDrivingStepId={autoDrivingStepId}
                    didAutoDriveStepId={didAutoDriveStepId}
                    isCopied={copiedStepId === step.id}
                    showNotes={showNotes}
                    onToggleDone={() => toggleStepDone(step.id)}
                    onOpen={(href) => void navigateApp(step, href)}
                    onAutoDrive={() => handleAutoDrive(step)}
                    onUndoAutoDrive={handleUndoAutoDrive}
                    onCopyPrompt={() => void handleCopyPrompt(step)}
                    onComplete={completeActiveAndAdvance}
                  >
                    <DemoStepActions
                      step={step}
                      doneActions={doneActions}
                      activeActionIndex={activeActionIndex}
                      autoHighlight={autoHighlight}
                      appConnected={appConnected}
                      missingLabels={missingLabels}
                      pinnedHighlight={pinnedHighlight}
                      runningTool={runningTool}
                      isResetting={isResetting}
                      onActivate={activateAction}
                      onRunTool={(idx, tool) => void runTool(step, idx, tool)}
                    />
                  </DemoActiveStep>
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
              <DemoResetButton
                isResetting={isResetting}
                isNavigating={isNavigating}
                variant="destructive"
                size="sm"
                onClick={() => setConfirmResetOpen(true)}
              >
                Ripristina e ricomincia
              </DemoResetButton>
            </div>
          </footer>
        </main>
      </div>
    </HighlightContext.Provider>
  );
}
