"use client";

import { AssistantMarkdown } from "@/components/dashboard/assistant-markdown";
import { AssistantPlanCard } from "@/components/dashboard/assistant-plan-card";
import { AssistantReasoning } from "@/components/dashboard/assistant-reasoning";
import { AssistantToolStep } from "@/components/dashboard/assistant-tool-step";
import { subscribeCopilotToggle } from "@/components/dashboard/copilot-events";
import { DictationButton } from "@/components/notes/dictation-button";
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
import { Button } from "@/components/ui/button";
import {
  ScrollArea,
  ScrollAreaContent,
  ScrollAreaScrollToEnd,
  ScrollAreaScrollbar,
  ScrollAreaThumb,
  ScrollAreaViewport,
} from "@/components/ui/scroll-area";
import { toast } from "@/components/ui/toast";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAgentStagedChanges } from "@/hooks/use-agent-staged-changes";
import { savesByItself } from "@/lib/assistant/autosaved-pages";
import {
  buildFollowUpPrompts,
  EMPTY_PAGE_CONTROLS,
  getVerifiedQuickPrompts,
  readPageControls,
  type PageControlsSnapshot,
  type PromptSuggestion,
} from "@/lib/assistant/follow-up-prompts";
import {
  assistantModelLabel,
  type AssistantUIMessage,
} from "@/lib/assistant/message-metadata";
import {
  ASSISTANT_PLAN_TOOL_NAME,
  ASSISTANT_SERVER_TOOL_NAMES,
} from "@/lib/assistant/tool-names";
import { assistantPlanSchema } from "@/lib/schemas/assistant-plan";
import {
  getUiSdkAgent,
  getUiSdkHistory,
  highlightAgentRefs,
  subscribeAgentApprovalPending,
} from "@/lib/ui-sdk-agent";
import { useChat } from "@ai-sdk/react";
import { bindPersistentLayer } from "@ui-sdk/core";
import { elementOf } from "@ui-sdk/core/observe";
import {
  describeEntry,
  type StagedChange,
} from "@ui-sdk/react/history";
import { withSource } from "@ui-sdk/react/observe";

type ChangeSource = Parameters<typeof withSource>[0];
import { useShortcut, useShortcutHint } from "@ui-sdk/react/shortcuts";
import {
  createTokenInputController,
  toLabel,
  TokenInput,
  TokenInputEditor,
  TokenInputToken,
  TokenInputTokenRemove,
  type TokenInputValue,
} from "@ui-sdk/react/token-input";
import {
  TriggerMenu,
  TriggerMenuContent,
  TriggerMenuEmpty,
  TriggerMenuItem,
  TriggerMenuList,
  TriggerMenuStatus,
  type TriggerDefinition,
  type TriggerMenuDataItem,
} from "@ui-sdk/react/trigger-menu";
import {
  DefaultChatTransport,
  lastAssistantMessageIsCompleteWithToolCalls,
} from "ai";
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  Loader2,
  PenLine,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

const SLASH_COMMANDS = [
  {
    value: "azioni",
    label: "azioni",
    description: "Mostra le tue attività in sospeso di oggi",
    prompt: "Cosa devo fare oggi? Mostrami le mie attività in sospeso",
  },
  {
    value: "riassumi",
    label: "riassumi",
    description: "Riassume la pagina corrente e i prossimi passi",
    prompt: "Riassumi lo stato di questa pagina e i prossimi passi",
  },
  {
    value: "posizioni",
    label: "posizioni",
    description: "Elenca le posizioni aperte",
    prompt: "Mostrami le posizioni aperte",
  },
  {
    value: "sessioni",
    label: "sessioni",
    description: "Mostra le sessioni in programma",
    prompt: "Quali sessioni ho in programma?",
  },
  {
    value: "compila",
    label: "compila",
    description: "Compila in anteprima i campi del modulo visibile",
    prompt: "Compila in anteprima i campi visibili su questa pagina: ",
  },
  {
    value: "filtra",
    label: "filtra",
    description: "Applica un filtro agli elementi visibili",
    prompt: "Filtra gli elementi visibili per ",
  },
] as const;

function samePageControls(
  a: PageControlsSnapshot,
  b: PageControlsSnapshot,
): boolean {
  if (
    a.hasFormFields !== b.hasFormFields ||
    a.activeTab !== b.activeTab ||
    a.submitLabel !== b.submitLabel ||
    a.formTitle !== b.formTitle ||
    a.buttons.length !== b.buttons.length ||
    a.tabs.length !== b.tabs.length ||
    a.links.length !== b.links.length
  ) {
    return false;
  }
  for (let i = 0; i < a.buttons.length; i++) {
    if (a.buttons[i] !== b.buttons[i]) return false;
  }
  for (let i = 0; i < a.tabs.length; i++) {
    if (a.tabs[i] !== b.tabs[i]) return false;
  }
  for (let i = 0; i < a.links.length; i++) {
    if (
      a.links[i].href !== b.links[i].href ||
      a.links[i].label !== b.links[i].label
    ) {
      return false;
    }
  }
  return true;
}

function toolLabel(name: string): string {
  switch (name) {
    case "snapshot":
      return "Lettura pagina";
    case "query":
      return "Ricerca opzioni";
    case "act":
      return "Azione UI";
    case "stageSuggestions":
      return "Anteprima suggerimenti";
    case "navigate":
      return "Navigazione";
    case "action_center":
      return "Attività in sospeso";
    case "list_positions":
      return "Ricerca posizioni";
    case "get_position":
      return "Dettaglio posizione";
    case "get_phase_preparation":
      return "Preparazione fase";
    case "list_applications":
      return "Ricerca candidature";
    case "get_application":
      return "Dettaglio candidatura";
    case "list_sessions":
      return "Ricerca sessioni";
    case "get_session":
      return "Dettaglio sessione";
    case "get_session_feedback":
      return "Stato riscontro";
    case "search_candidates":
      return "Ricerca candidati";
    case "get_candidate":
      return "Dettaglio candidato";
    case "list_exercises":
      return "Ricerca esercizi";
    case "get_exercise":
      return "Dettaglio esercizio";
    case "list_presets":
      return "Elenco preset";
    case "list_reasons":
      return "Elenco motivi";
    case "list_users":
      return "Ricerca utenti";
    case "list_path_templates":
      return "Modelli di percorso";
    case "list_reference_data":
      return "Dati di riferimento";
    case ASSISTANT_PLAN_TOOL_NAME:
      return "Piano operativo";
    default:
      return name;
  }
}

function compactSnapshot(
  items: ReturnType<NonNullable<ReturnType<typeof getUiSdkAgent>>["snapshot"]>,
) {
  return items
    .filter((item) => item.component !== "tooltip" && !item.offPage)
    .map((item) => {
      const clean = { ...item };
      delete clean.source;
      return clean;
    });
}

async function waitForRouteChange(
  pathBefore: string,
  isStopped: () => boolean,
): Promise<string | undefined> {
  if (typeof window === "undefined") return undefined;
  const maxAttempts = 20; // ~3s total (20 * 150ms)
  for (let i = 0; i < maxAttempts && !isStopped(); i++) {
    await new Promise((resolve) => window.setTimeout(resolve, 150));
    if (window.location.pathname !== pathBefore) {
      const destination = window.location.pathname;
      // Allow the destination route's UI SDK controls to finish mounting.
      await new Promise((resolve) => window.setTimeout(resolve, 350));
      return destination;
    }
  }
  return undefined;
}

async function waitForTargetRoute(
  targetPath: string,
  isStopped: () => boolean,
): Promise<{ arrived: boolean; currentPath: string }> {
  if (typeof window === "undefined") {
    return { arrived: false, currentPath: "" };
  }
  const parsed = new URL(targetPath, window.location.origin);
  const matchesTarget = () =>
    window.location.pathname === parsed.pathname &&
    (!parsed.search || window.location.search === parsed.search);

  const maxAttempts = 42; // ~5s total (42 * 120ms)
  for (let i = 0; i < maxAttempts && !isStopped(); i++) {
    if (matchesTarget()) {
      // Allow the destination route's UI SDK controls to finish mounting.
      await new Promise((resolve) => window.setTimeout(resolve, 250));
      return {
        arrived: true,
        currentPath: `${window.location.pathname}${window.location.search}`,
      };
    }
    await new Promise((resolve) => window.setTimeout(resolve, 120));
  }
  return {
    arrived: matchesTarget(),
    currentPath: `${window.location.pathname}${window.location.search}`,
  };
}

/**
 * Non-modal AI Copilot panel powered by UI SDK's agent bridge (`snapshot`,
 * `query`, `act`), `stageChanges` preview/revert, and `createHistory` undo.
 *
 * Marked with `data-agent-hidden` so the agent operates exclusively on the
 * underlying dashboard page and never inspects or drives its own chat UI.
 */
// Keep the assistant in the browser top layer above modal dialogs without
// making it inert, while yielding to blocking agent approval AlertDialogs.
function PersistentOverlayLayer({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const wrapper = ref.current;
    if (!wrapper) return;
    if (typeof wrapper.showPopover === "function") {
      try {
        wrapper.showPopover();
      } catch {
        // Ignore if already open or unsupported in the current environment.
      }
    }

    let release: (() => void) | null = bindPersistentLayer(wrapper);
    const unsubApproval = subscribeAgentApprovalPending((pending) => {
      if (pending) {
        release?.();
        release = null;
      } else if (!release) {
        release = bindPersistentLayer(wrapper);
      }
    });

    return () => {
      unsubApproval();
      release?.();
      release = null;
      if (typeof wrapper.hidePopover === "function") {
        try {
          wrapper.hidePopover();
        } catch {
          // Ignore if already hidden.
        }
      }
    };
  }, []);

  return (
    <div
      ref={ref}
      popover="manual"
      data-agent-hidden=""
      className="inset-auto m-0 size-0 overflow-visible border-0 bg-transparent p-0"
    >
      {children}
    </div>
  );
}

type QueuedManualChange = {
  ref: string;
  label: string;
  key: string;
  value: unknown;
};

const outboundManualChangesByViewer = new Map<string, QueuedManualChange[]>();
const lastTurnPathnameByViewer = new Map<string, string>();

function drainOutboundManualChanges(viewer: string): QueuedManualChange[] {
  const changes = outboundManualChangesByViewer.get(viewer) ?? [];
  outboundManualChangesByViewer.delete(viewer);
  return changes;
}

function tokenValueToPrompt(value: TokenInputValue): string {
  return value
    .map((segment) =>
      typeof segment === "string" ? segment : `"${segment.label}"`,
    )
    .join("");
}

export function UiCopilotSheet({ viewer }: { viewer: string }) {
  const pendingManualChangesRef = useRef<Map<string, QueuedManualChange>>(
    new Map(),
  );

  const assistantTransport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/assistant",
        body: () => {
          const manualChanges = drainOutboundManualChanges(viewer);
          const currentPathname = window.location.pathname;
          const previousPathname = lastTurnPathnameByViewer.get(viewer);
          return {
            viewer,
            pathname: currentPathname,
            ...(previousPathname && previousPathname !== currentPathname
              ? { previousPathname }
              : {}),
            ...(manualChanges.length > 0 ? { manualChanges } : {}),
          };
        },
      }),
    [viewer],
  );
  const pathname = usePathname();
  const router = useRouter();
  const inDashboard =
    pathname === "/dashboard" || pathname.startsWith("/dashboard/");

  const [open, setOpen] = useState(false);
  const panelOpen = open && inDashboard;
  const [composerValue, setComposerValue] = useState<TokenInputValue>([]);
  const [composerController] = useState(() => createTokenInputController());
  const [isNavigating, setIsNavigating] = useState(false);
  const [agentUndoSummary, setAgentUndoSummary] = useState<{
    count: number;
    descriptions: string[];
  }>({ count: 0, descriptions: [] });
  const [isUndoing, setIsUndoing] = useState(false);
  const isSeekingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const stoppedRef = useRef(false);
  const panelRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLDivElement>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [pageControls, setPageControls] =
    useState<PageControlsSnapshot>(EMPTY_PAGE_CONTROLS);
  const [mentionableControls, setMentionableControls] = useState<string[]>([]);
  const [lastTurnPathname, setLastTurnPathname] = useState<string | null>(
    null,
  );
  const copilotHint = useShortcutHint("mod+j");
  const undoHint = useShortcutHint("mod+z");

  const { sessions, staged, stage, accept, revertLast, revertAll } =
    useAgentStagedChanges();
  const stageRef = useRef(stage);

  useEffect(() => {
    stageRef.current = stage;
  }, [stage]);

  const prevPathnameRef = useRef(pathname);

  // Clear stale per-page staged previews, undo history and manual edit queue
  // when navigating to a different route where previous controls unmounted.
  useEffect(() => {
    if (prevPathnameRef.current === pathname) return;
    prevPathnameRef.current = pathname;
    accept();
    pendingManualChangesRef.current.clear();
    outboundManualChangesByViewer.delete(viewer);
    setAgentUndoSummary({ count: 0, descriptions: [] });
    getUiSdkHistory()?.clear();
  }, [pathname, accept, viewer]);

  useShortcut("mod+j", () => setOpen((prev) => !prev), {
    when: () => inDashboard,
    description: "Apri o chiudi l'assistente AI",
  });

  useEffect(() => {
    return subscribeCopilotToggle(() => {
      if (!inDashboard) return;
      setOpen((prev) => !prev);
    });
  }, [inDashboard]);

  // Track active (unreverted) agent history entries so Annulla selectively
  // reverts AI edits via history.undoSource("agent") while preserving manual edits.
  useEffect(() => {
    const history = getUiSdkHistory();
    if (!history) return;

    const syncAgentHistory = () => {
      if (isSeekingRef.current) return;
      const pos = history.position();
      const active = history
        .entries()
        .slice(0, pos)
        .filter((entry) => entry.source === "agent" && !entry.reverted);
      const nextCount = active.length;
      const nextDescriptions = active.slice(-3).map(describeEntry);
      setAgentUndoSummary((prev) =>
        prev.count === nextCount &&
        prev.descriptions.length === nextDescriptions.length &&
        prev.descriptions.every((d, i) => d === nextDescriptions[i])
          ? prev
          : { count: nextCount, descriptions: nextDescriptions },
      );
    };

    syncAgentHistory();
    const unsubscribe = history.subscribe(syncAgentHistory);
    return () => {
      unsubscribe();
    };
  }, []);

  const {
    messages,
    sendMessage,
    regenerate,
    addToolOutput,
    stop,
    status,
    error,
    clearError,
    setMessages,
  } = useChat<AssistantUIMessage>({
      id: `ui-copilot-${viewer}`,
      transport: assistantTransport,
      onFinish: () => {
        const currentPath =
          typeof window !== "undefined" ? window.location.pathname : "";
        if (currentPath) {
          lastTurnPathnameByViewer.set(viewer, currentPath);
          setLastTurnPathname(currentPath);
        }
      },
      sendAutomaticallyWhen: ({ messages: currentMessages }) => {
        if (stoppedRef.current) return false;
        if (
          !lastAssistantMessageIsCompleteWithToolCalls({
            messages: currentMessages,
          })
        ) {
          return false;
        }
        const last = currentMessages[currentMessages.length - 1];
        const toolCount =
          last?.parts.filter(
            (part) =>
              typeof part.type === "string" &&
              (part.type.startsWith("tool-") || part.type === "dynamic-tool"),
          ).length ?? 0;
        // At 10 tool calls /api/assistant forces a written answer, so one more
        // request still goes out; past that, stop as a safety net.
        return toolCount <= 10;
      },
      async onToolCall({ toolCall }) {
        if (stoppedRef.current) return;

        const emitOutput = (output: unknown) => {
          if (stoppedRef.current) return;
          void addToolOutput({
            tool: toolCall.toolName,
            toolCallId: toolCall.toolCallId,
            output,
          });
        };

        const name = toolCall.toolName;
        // Server-executed tools stream their own output from /api/assistant.
        if (ASSISTANT_SERVER_TOOL_NAMES.has(name)) {
          return;
        }

        const agent = getUiSdkAgent();
        if (!agent) {
          emitOutput({ error: "Bridge UI SDK non disponibile" });
          return;
        }

        try {
          if (name === "snapshot") {
            const rawSnapshot = agent.snapshot();
            const controls = compactSnapshot(rawSnapshot);
            const links = readPageControls(rawSnapshot)
              .links.filter((link) => link.label.length > 0)
              .slice(0, 25);
            emitOutput({ controls, links });
            return;
          }

          if (name === "query") {
            const output = await agent.query(
              (toolCall.input ?? {}) as Parameters<typeof agent.query>[0],
            );
            emitOutput(output);
            return;
          }

          if (name === "stageSuggestions") {
            const payload = toolCall.input as {
              summary?: string;
              changes?: StagedChange[];
            };
            const applied = await stageRef.current(
              payload.summary ?? "Modifiche proposte dall'assistente",
              payload.changes ?? [],
            );
            emitOutput({
              ok: applied.length > 0,
              appliedCount: applied.length,
              applied,
              ...(applied.length > 0 && savesByItself(window.location.pathname)
                ? { savedInDraft: true }
                : {}),
            });
            return;
          }

          if (name === "navigate") {
            const { path } = (toolCall.input ?? {}) as { path?: string };
            if (!path || !path.startsWith("/dashboard")) {
              emitOutput({ error: "Percorso non consentito" });
              return;
            }
            const parsed =
              typeof window !== "undefined"
                ? new URL(path, window.location.origin)
                : null;
            const alreadyHere =
              parsed !== null &&
              window.location.pathname === parsed.pathname &&
              (!parsed.search || window.location.search === parsed.search);

            if (alreadyHere) {
              emitOutput({
                ok: true,
                navigatedTo: `${window.location.pathname}${window.location.search}`,
                arrived: true,
                alreadyOnPage: true,
              });
              return;
            }

            setIsNavigating(true);
            try {
              router.push(path as Route);
              const { arrived, currentPath } = await waitForTargetRoute(
                path,
                () => stoppedRef.current,
              );
              emitOutput({
                ok: arrived,
                navigatedTo: currentPath || path,
                arrived,
              });
            } finally {
              setIsNavigating(false);
            }
            return;
          }

          if (name === "act") {
            const pathBefore =
              typeof window !== "undefined" ? window.location.pathname : "";
            const actInput = toolCall.input as Parameters<typeof agent.act>[0];
            const currentControls = agent.snapshot();
            const pressedSubmit = Boolean(
              actInput.steps?.some((step) => {
                if (step.action !== "press") return false;
                const matched = currentControls.find(
                  (c) => c.ref === step.ref || c.label === step.ref,
                );
                const resolvedRef = matched?.ref ?? step.ref;
                try {
                  const el = elementOf(resolvedRef);
                  return (
                    el instanceof HTMLButtonElement &&
                    (el.type === "submit" || el.closest("form") !== null)
                  );
                } catch {
                  return false;
                }
              }),
            );

            const controller = new AbortController();
            abortControllerRef.current = controller;
            const output = await agent.act(actInput, {
              signal: controller.signal,
            });
            if (abortControllerRef.current === controller) {
              abortControllerRef.current = null;
            }
            const changedRefs = output.steps
              .filter((step) => (step.changes?.length ?? 0) > 0)
              .map((step) => step.ref);
            if (changedRefs.length > 0) {
              highlightAgentRefs(changedRefs);
            }

            // If a form submit button was pressed, give Next.js Server Action
            // redirects a brief window to settle so follow-up steps (e.g.
            // "salva e pubblica") see the destination page.
            const navigatedTo = pressedSubmit
              ? await waitForRouteChange(pathBefore, () => stoppedRef.current)
              : undefined;

            const payload = navigatedTo ? { ...output, navigatedTo } : output;
            emitOutput(
              output.ok
                ? payload
                : {
                    ...payload,
                    hint: "Controllo non trovato o ref scaduto: chiama snapshot per leggere i controlli attuali della pagina.",
                  },
            );
            return;
          }

          emitOutput({ error: `Strumento non supportato: ${name}` });
        } catch (err) {
          emitOutput({
            error:
              err instanceof Error ? err.message : "Errore durante l'azione UI",
          });
        }
      },
    });

  const stopRef = useRef(stop);
  useEffect(() => {
    stopRef.current = stop;
  }, [stop]);

  useEffect(
    () => () => {
      stoppedRef.current = true;
      abortControllerRef.current?.abort();
      getUiSdkHistory()?.clear();
      void stopRef.current();
    },
    [],
  );

  const isBusy = status === "submitted" || status === "streaming" || isNavigating;

  // Observe UI SDK changes via agent.subscribe(): refresh quick prompts when
  // page controls change and queue manual user edits for the next turn.
  useEffect(() => {
    if (!inDashboard) return;
    const agent = getUiSdkAgent();
    if (!agent) return;

    let rescanTimer: number | null = null;
    const scan = () => {
      if (!panelOpen) return;
      const rawSnapshot = agent.snapshot();
      const next = readPageControls(rawSnapshot);
      setPageControls((prev) => (samePageControls(prev, next) ? prev : next));

      const labels: string[] = [];
      const seen = new Set<string>();
      for (const entry of rawSnapshot) {
        if (
          entry.offPage ||
          entry.component === "tooltip" ||
          entry.component === "more"
        ) {
          continue;
        }
        const label = entry.label?.trim();
        if (!label || seen.has(label)) continue;
        seen.add(label);
        labels.push(label);
        if (labels.length >= 25) break;
      }
      setMentionableControls((prev) =>
        prev.length === labels.length &&
        prev.every((value, idx) => value === labels[idx])
          ? prev
          : labels,
      );
    };

    const t0 = panelOpen ? window.setTimeout(scan, 0) : null;
    const t1 = panelOpen ? window.setTimeout(scan, 250) : null;
    const t2 = panelOpen ? window.setTimeout(scan, 900) : null;

    const unsubscribe = agent.subscribe((change) => {
      if (
        change.source !== "agent" &&
        change.source !== "programmatic" &&
        change.key !== "open"
      ) {
        pendingManualChangesRef.current.set(`${change.ref}:${change.key}`, {
          ref: change.ref,
          label: change.label ?? change.ref,
          key: change.key,
          value: change.value,
        });
      }
      if (panelOpen) {
        if (rescanTimer !== null) window.clearTimeout(rescanTimer);
        rescanTimer = window.setTimeout(scan, 200);
      }
    });

    return () => {
      unsubscribe();
      if (t0 !== null) window.clearTimeout(t0);
      if (t1 !== null) window.clearTimeout(t1);
      if (t2 !== null) window.clearTimeout(t2);
      if (rescanTimer !== null) window.clearTimeout(rescanTimer);
    };
  }, [inDashboard, panelOpen, pathname, isBusy, staged]);

  const quickPrompts = useMemo(
    () => getVerifiedQuickPrompts(pathname, pageControls),
    [pathname, pageControls],
  );

  const slashPromptMeta = useMemo(() => {
    const map = new Map<string, { description: string; prompt: string }>();
    for (const cmd of SLASH_COMMANDS) {
      map.set(cmd.value, { description: cmd.description, prompt: cmd.prompt });
    }
    quickPrompts.forEach((suggestion, idx) => {
      const key = `pagina-${idx + 1}`;
      map.set(key, {
        description: suggestion.prompt,
        prompt: suggestion.prompt,
      });
    });
    return map;
  }, [quickPrompts]);

  const composerTriggers = useMemo<TriggerDefinition<string>[]>(() => {
    const slashItems: TriggerMenuDataItem<string>[] = [
      ...SLASH_COMMANDS.map((cmd) => ({
        value: cmd.value,
        label: cmd.label,
        keywords: [cmd.description],
      })),
      ...quickPrompts.map((suggestion, idx) => ({
        value: `pagina-${idx + 1}`,
        label: `suggerimento-${idx + 1}`,
        keywords: [suggestion.prompt],
      })),
    ];

    const controlItems: TriggerMenuDataItem<string>[] = mentionableControls.map(
      (label) => ({
        value: label,
        label,
      }),
    );

    const triggers: TriggerDefinition<string>[] = [
      {
        char: "/",
        boundary: "start",
        type: "command",
        items: slashItems,
      },
    ];

    if (controlItems.length > 0) {
      triggers.push({
        char: "@",
        type: "control",
        spaces: 2,
        maxVisible: 12,
        items: controlItems,
      });
    }

    return triggers;
  }, [mentionableControls, quickPrompts]);

  const navigatedSinceLastTurn =
    lastTurnPathname !== null && lastTurnPathname !== pathname;

  const followUps = useMemo(() => {
    if (isBusy || error || messages.length === 0) {
      return { heading: "", prompts: [] as PromptSuggestion[] };
    }
    return buildFollowUpPrompts({
      pathname,
      messages,
      staged: Boolean(staged),
      pageControls,
      navigatedSinceLastTurn,
    });
  }, [
    isBusy,
    error,
    messages,
    pathname,
    staged,
    pageControls,
    navigatedSinceLastTurn,
  ]);

  const busyLabel = useMemo(() => {
    if (isNavigating) return "Apertura pagina in corso...";
    const lastMessage = messages[messages.length - 1];
    if (lastMessage?.role === "assistant") {
      // Reply text or reasoning streaming in is its own progress indicator.
      const lastPart = lastMessage.parts[lastMessage.parts.length - 1];
      if (
        status === "streaming" &&
        (lastPart?.type === "text" || lastPart?.type === "reasoning") &&
        lastPart.text.trim()
      ) {
        return null;
      }
      for (let i = lastMessage.parts.length - 1; i >= 0; i--) {
        const part = lastMessage.parts[i];
        if (
          typeof part.type === "string" &&
          (part.type.startsWith("tool-") || part.type === "dynamic-tool")
        ) {
          const state = (part as { state?: string }).state;
          if (state !== "output-available" && state !== "output-error") {
            const toolName =
              part.type === "dynamic-tool"
                ? (part as { toolName: string }).toolName
                : part.type.replace(/^tool-/, "");
            return `${toolLabel(toolName)} in corso...`;
          }
        }
      }
    }
    return "Elaborazione in corso...";
  }, [isNavigating, messages, status]);

  const composerText = useMemo(
    () => tokenValueToPrompt(composerValue),
    [composerValue],
  );

  const handleComposerChange = (next: TokenInputValue) => {
    const expanded: TokenInputValue = [];
    let didExpandCommand = false;
    for (const segment of next) {
      if (typeof segment !== "string" && segment.type === "command") {
        const prompt = slashPromptMeta.get(segment.value)?.prompt;
        if (prompt) {
          expanded.push(prompt);
          didExpandCommand = true;
          continue;
        }
      }
      expanded.push(segment);
    }
    setComposerValue(didExpandCommand ? expanded : next);
  };

  const handleSend = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isBusy) return;

    stoppedRef.current = false;
    outboundManualChangesByViewer.set(
      viewer,
      Array.from(pendingManualChangesRef.current.values()),
    );
    pendingManualChangesRef.current.clear();
    clearError();
    setComposerValue([]);
    composerController.clear();
    void sendMessage({ text: trimmed });
  };

  const handleSuggestionClick = (suggestion: PromptSuggestion) => {
    if (isBusy) return;
    if (suggestion.mode === "send") {
      handleSend(suggestion.prompt);
      return;
    }

    setComposerValue([suggestion.prompt]);
    window.requestAnimationFrame(() => {
      composerController.focus();
    });
  };

  const handleStop = () => {
    stoppedRef.current = true;
    setIsNavigating(false);
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    return stop();
  };

  /** Cancels any pending request, then empties the conversation and its undo state. */
  const clearConversation = async () => {
    setConfirmClearOpen(false);
    if (isBusy) {
      await handleStop();
    }
    accept();
    clearError();
    setComposerValue([]);
    composerController.clear();
    setMessages([]);
    lastTurnPathnameByViewer.delete(viewer);
    setLastTurnPathname(null);
    pendingManualChangesRef.current.clear();
    outboundManualChangesByViewer.delete(viewer);
    setAgentUndoSummary({ count: 0, descriptions: [] });
    getUiSdkHistory()?.clear();
  };

  // Close the panel on a real click outside it. The toggle button, the clear
  // confirmation and any page dialog or popup (which the assistant may be
  // filling) do not count as outside.
  useEffect(() => {
    if (!panelOpen || confirmClearOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      if (!event.isTrusted) return;
      const target = event.target;
      if (!(target instanceof Element) || !target.isConnected) return;
      if (
        panelRef.current?.contains(target) ||
        toggleRef.current?.contains(target) ||
        target.closest(
          '[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"], [data-slot="toast-region"], [data-slot="trigger-menu-content"]',
        ) ||
        document.querySelector('[role="dialog"][aria-modal="true"], [role="alertdialog"]')
      ) {
        return;
      }
      setOpen(false);
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [panelOpen, confirmClearOpen]);

  const handleUndoAgent = async (source: ChangeSource = "mouse") => {
    const history = getUiSdkHistory();
    if (!history || agentUndoSummary.count === 0) return;
    setIsUndoing(true);
    isSeekingRef.current = true;
    try {
      await withSource(source, () => history.undoSource("agent"));
      if (staged) {
        accept();
      }
      const pos = history.position();
      const remaining = history
        .entries()
        .slice(0, pos)
        .filter((entry) => entry.source === "agent" && !entry.reverted);
      setAgentUndoSummary({
        count: remaining.length,
        descriptions: remaining.slice(-3).map(describeEntry),
      });
      toast.success("Modifiche dell'assistente annullate (modifiche manuali preservate)");
    } finally {
      isSeekingRef.current = false;
      setIsUndoing(false);
    }
  };

  useShortcut("mod+z", () => void handleUndoAgent("keyboard"), {
    allowInInput: false,
    layer: () => panelRef.current,
    when: () => panelOpen && !isUndoing && agentUndoSummary.count > 0,
    description: "Annulla le modifiche dell'assistente preservando quelle manuali",
  });

  const handleRevertLastStaged = async () => {
    isSeekingRef.current = true;
    try {
      await revertLast();
      toast.success("Ultima anteprima AI ripristinata");
    } finally {
      isSeekingRef.current = false;
    }
  };

  const handleRevertAllStaged = async () => {
    isSeekingRef.current = true;
    try {
      await revertAll();
      toast.success("Tutte le anteprime AI ripristinate");
    } finally {
      isSeekingRef.current = false;
    }
  };

  if (!inDashboard) {
    return null;
  }

  return (
    <div data-agent-hidden="" ref={toggleRef}>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              variant={open ? "secondary" : "ghost"}
              size="sm"
              className="gap-1.5 text-muted-foreground hover:text-foreground"
              aria-label="Assistente AI"
              aria-expanded={open}
              aria-keyshortcuts={copilotHint.ariaKeyshortcuts}
              onClick={() => setOpen((prev) => !prev)}
            />
          }
        >
          <Sparkles className="size-4 text-primary" />
          <span className="hidden sm:inline">Assistente</span>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          Assistente AI pagina{" "}
          <kbd
            className="ml-1 font-sans text-[11px] opacity-80"
            aria-hidden="true"
          >
            {copilotHint.text}
          </kbd>
        </TooltipContent>
      </Tooltip>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <PersistentOverlayLayer>
            <AlertDialog
              open={confirmClearOpen}
              onOpenChange={setConfirmClearOpen}
            >
              <AlertDialogContent data-agent-hidden="">
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    Svuotare la conversazione?
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    L&apos;assistente sta ancora lavorando: la richiesta in
                    corso verrà annullata e la conversazione cancellata.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Continua</AlertDialogCancel>
                  <AlertDialogAction
                    variant="destructive"
                    onClick={() => void clearConversation()}
                  >
                    Annulla richiesta e svuota
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <aside
              ref={panelRef}
              data-agent-hidden=""
              aria-label="Assistente AI"
              className="fixed inset-y-0 right-0 z-50 flex h-dvh w-full max-w-md flex-col border-l bg-popover text-popover-foreground shadow-xl"
            >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b bg-popover px-4 py-3">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="size-4 shrink-0 text-primary" />
              <div className="min-w-0">
                <h2 className="font-heading text-sm font-semibold leading-none truncate">
                  Assistente DevRecruit
                </h2>
                <p className="mt-1 text-xs text-muted-foreground truncate">
                  Cerca candidature, prepara sessioni e compila moduli in anteprima
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {agentUndoSummary.count > 0 && (
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isUndoing}
                        aria-keyshortcuts={undoHint.ariaKeyshortcuts}
                        onClick={() => void handleUndoAgent("mouse")}
                      />
                    }
                  >
                    <Undo2 className="size-3.5" />
                    Annulla AI ({agentUndoSummary.count})
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="max-w-xs">
                    <p className="font-medium">
                      Annulla modifiche AI ({undoHint.text})
                    </p>
                    <p className="text-[11px] opacity-85">
                      Preserva le modifiche manuali fatte dopo.
                    </p>
                    {agentUndoSummary.descriptions.length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-[11px] opacity-90">
                        {agentUndoSummary.descriptions.map((desc, idx) => (
                          <li key={idx}>· {desc}</li>
                        ))}
                      </ul>
                    )}
                  </TooltipContent>
                </Tooltip>
              )}
              {messages.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Svuota conversazione"
                  onClick={() => {
                    if (isBusy) {
                      setConfirmClearOpen(true);
                    } else {
                      void clearConversation();
                    }
                  }}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Chiudi assistente"
                onClick={() => setOpen(false)}
              >
                <X className="size-4" />
              </Button>
            </div>
          </div>

          {staged && (
            <div className="flex shrink-0 flex-col gap-2 border-b bg-primary/5 px-4 py-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-foreground">
                    {savesByItself(pathname)
                      ? "Compilato dall'AI, già nella bozza"
                      : "Anteprima AI"}{" "}
                    · {sessions.length}{" "}
                    {sessions.length === 1 ? "richiesta" : "richieste"} (
                    {staged.applied.length}{" "}
                    {staged.applied.length === 1 ? "campo" : "campi"} nell&apos;ultima)
                  </p>
                  <p className="mt-0.5 text-muted-foreground">
                    {staged.summary}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="xs"
                  variant="default"
                  onClick={accept}
                >
                  <Check className="size-3" />
                  Mantieni
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  data-demo-target="assistant-revert"
                  onClick={handleRevertLastStaged}
                >
                  <RotateCcw className="size-3" />
                  {sessions.length > 1 ? "Ripristina ultima" : "Ripristina"}
                </Button>
                {sessions.length > 1 && (
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    onClick={handleRevertAllStaged}
                  >
                    Ripristina tutte
                  </Button>
                )}
              </div>
            </div>
          )}

          <ScrollArea
            stickToEnd
            className="relative flex min-h-0 flex-1 flex-col"
          >
            <ScrollAreaViewport
              role="region"
              aria-label="Cronologia conversazione assistente"
              className="min-h-0 flex-1 overflow-y-auto outline-none"
            >
            <ScrollAreaContent className="px-4 py-3 flex flex-col gap-3">
            {messages.length === 0 ? (
              <div className="flex flex-col gap-3 py-4">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Chiedimi di leggere, filtrare o compilare in anteprima i campi
                  visibili su questa pagina. Le azioni distruttive richiedono
                  sempre la tua conferma.
                </p>
                <div className="flex flex-col gap-1.5">
                  {quickPrompts.map((suggestion) => {
                    const isDraft = suggestion.mode === "draft";
                    return (
                      <button
                        key={suggestion.prompt}
                        type="button"
                        onClick={() => handleSuggestionClick(suggestion)}
                        title={
                          isDraft
                            ? "Inserisce nel campo messaggio da personalizzare prima dell'invio"
                            : "Avvia subito questa richiesta"
                        }
                        className={
                          isDraft
                            ? "flex items-start justify-between gap-2 rounded-lg border border-dashed bg-card/60 px-3 py-2 text-left text-xs text-foreground transition-colors hover:bg-muted"
                            : "flex items-start justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-left text-xs text-foreground transition-colors hover:bg-muted"
                        }
                      >
                        <span className="min-w-0 flex-1">
                          {suggestion.prompt}
                        </span>
                        {isDraft ? (
                          <PenLine
                            aria-hidden="true"
                            className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
                          />
                        ) : (
                          <ArrowUpRight
                            aria-hidden="true"
                            className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              messages.map((message) => {
                const isUser = message.role === "user";
                return (
                  <div
                    key={message.id}
                    className={
                      isUser
                        ? "ml-8 self-end rounded-xl bg-primary px-3 py-2 text-xs text-primary-foreground whitespace-pre-wrap"
                        : "mr-4 self-start flex flex-col gap-1.5 max-w-full"
                    }
                  >
                    {message.parts.map((part, idx) => {
                      if (part.type === "text") {
                        const display = part.text;
                        if (!display.trim()) return null;
                        return isUser ? (
                          <span key={idx}>{display}</span>
                        ) : (
                          <div
                            key={idx}
                            className="rounded-xl border bg-card px-3 py-2 text-xs text-foreground leading-relaxed"
                          >
                            <AssistantMarkdown content={display} />
                          </div>
                        );
                      }

                      if (part.type === "reasoning") {
                        if (!part.text.trim()) return null;
                        return (
                          <AssistantReasoning
                            key={idx}
                            text={part.text}
                            streaming={part.state === "streaming" && isBusy}
                          />
                        );
                      }

                      if (
                        part.type.startsWith("tool-") ||
                        part.type === "dynamic-tool"
                      ) {
                        const toolName =
                          part.type === "dynamic-tool"
                            ? (part as { toolName: string }).toolName
                            : part.type.replace(/^tool-/, "");
                        const toolPart = part as {
                          toolCallId?: string;
                          state?: string;
                          input?: unknown;
                          output?: unknown;
                          errorText?: string;
                        };
                        if (
                          toolName === ASSISTANT_PLAN_TOOL_NAME &&
                          toolPart.state === "output-available" &&
                          toolPart.output &&
                          typeof toolPart.output === "object" &&
                          "plan" in toolPart.output
                        ) {
                          const parsedPlan = assistantPlanSchema.safeParse(
                            (toolPart.output as { plan: unknown }).plan,
                          );
                          if (parsedPlan.success) {
                            return (
                              <AssistantPlanCard
                                key={toolPart.toolCallId ?? idx}
                                plan={parsedPlan.data}
                              />
                            );
                          }
                        }
                        return (
                          <AssistantToolStep
                            key={idx}
                            name={toolName}
                            label={toolLabel(toolName)}
                            state={toolPart.state}
                            input={toolPart.input}
                            output={toolPart.output}
                            errorText={toolPart.errorText}
                          />
                        );
                      }

                      return null;
                    })}
                    {!isUser && message.metadata && (
                      <p
                        className={
                          message.metadata.fallbackReason
                            ? "text-[10px] text-amber-600 dark:text-amber-400"
                            : "text-[10px] text-muted-foreground"
                        }
                      >
                        {assistantModelLabel(message.metadata.modelId)}
                        {message.metadata.fallbackReason &&
                          ` · modello di riserva: ${message.metadata.fallbackReason}`}
                      </p>
                    )}
                  </div>
                );
              })
            )}

            {!isBusy && !error && followUps.prompts.length > 0 && (
              <div
                aria-label={followUps.heading || "Prossimi passi"}
                className="mt-1 flex flex-col gap-1.5 border-t border-border/60 pt-2.5"
              >
                <span className="text-[11px] font-medium text-muted-foreground">
                  {followUps.heading}
                </span>
                <div className="flex flex-col gap-1.5">
                  {followUps.prompts.map((suggestion) => {
                    const isDraft = suggestion.mode === "draft";
                    return (
                      <button
                        key={suggestion.prompt}
                        type="button"
                        onClick={() => handleSuggestionClick(suggestion)}
                        title={
                          isDraft
                            ? "Inserisce nel campo messaggio da personalizzare prima dell'invio"
                            : "Avvia subito questa richiesta"
                        }
                        className={
                          isDraft
                            ? "flex items-start justify-between gap-2 rounded-lg border border-dashed bg-card/50 px-2.5 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-muted"
                            : "flex items-start justify-between gap-2 rounded-lg border bg-card/80 px-2.5 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-muted"
                        }
                      >
                        <span className="min-w-0 flex-1">
                          {suggestion.prompt}
                        </span>
                        {isDraft ? (
                          <PenLine
                            aria-hidden="true"
                            className="mt-0.5 size-3 shrink-0 text-muted-foreground"
                          />
                        ) : (
                          <ArrowUpRight
                            aria-hidden="true"
                            className="mt-0.5 size-3 shrink-0 text-muted-foreground"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {isBusy && busyLabel && (
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="size-3 animate-spin" />
                <span>{busyLabel}</span>
              </div>
            )}

            {error && (
              <div className="flex items-start justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <span>
                  {error.message || "Errore durante la richiesta all'assistente."}
                </span>
                {messages.length > 0 && (
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    className="shrink-0"
                    onClick={() => {
                      stoppedRef.current = false;
                      clearError();
                      void regenerate();
                    }}
                  >
                    <RotateCcw className="size-3" />
                    Riprova
                  </Button>
                )}
              </div>
            )}
            </ScrollAreaContent>
            </ScrollAreaViewport>
            <ScrollAreaScrollbar orientation="vertical">
              <ScrollAreaThumb />
            </ScrollAreaScrollbar>
            <ScrollAreaScrollToEnd
              aria-label="Vai all'ultimo messaggio"
              render={
                <Button
                  type="button"
                  size="xs"
                  variant="secondary"
                  className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 border opacity-0 shadow-md transition-opacity data-visible:pointer-events-auto data-visible:opacity-100"
                />
              }
            >
              <ArrowDown className="size-3" aria-hidden="true" />
              Ultimo messaggio
            </ScrollAreaScrollToEnd>
          </ScrollArea>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              handleSend(composerText);
            }}
            className="shrink-0 border-t bg-popover p-3 flex flex-col gap-2"
          >
            <TokenInput
              controller={composerController}
              value={composerValue}
              onValueChange={handleComposerChange}
              onSubmit={(val) => handleSend(tokenValueToPrompt(val))}
              disabled={isBusy}
              tokenDeletion="whole"
              renderToken={(token) => (
                <TokenInputToken className="mx-0.5 inline-flex items-center gap-1 rounded-md border border-primary/25 bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-foreground align-baseline">
                  <span>@{token.label}</span>
                  <TokenInputTokenRemove
                    aria-label={`Rimuovi ${token.label}`}
                    className="inline-flex size-3.5 items-center justify-center rounded-sm text-muted-foreground hover:bg-primary/15 hover:text-foreground"
                  >
                    <X className="size-2.5" aria-hidden="true" />
                  </TokenInputTokenRemove>
                </TokenInputToken>
              )}
            >
              <TokenInputEditor
                placeholder="Scrivi una richiesta, @ per citare un controllo o / per comandi…"
                aria-label="Messaggio per l'assistente AI"
                className="min-h-14 max-h-32 w-full overflow-y-auto rounded-lg border border-input bg-transparent px-2.5 py-2 text-xs leading-relaxed transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 data-disabled:cursor-not-allowed data-disabled:bg-input/50 data-disabled:opacity-50 data-empty:before:pointer-events-none data-empty:before:text-muted-foreground data-empty:before:content-[attr(aria-placeholder)] dark:bg-input/30 dark:data-disabled:bg-input/80"
              />
              <TriggerMenu triggers={composerTriggers}>
                <TriggerMenuStatus className="sr-only" />
                <TriggerMenuContent
                  side="top"
                  align="start"
                  sideOffset={6}
                  className="z-50 max-h-56 w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-lg bg-popover p-1 text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none"
                >
                  <TriggerMenuEmpty className="px-2.5 py-2 text-xs text-muted-foreground">
                    Nessun suggerimento
                  </TriggerMenuEmpty>
                  <TriggerMenuList>
                    {(state) =>
                      (state.items as TriggerMenuDataItem<string>[]).map(
                        (item) => {
                          const meta =
                            state.trigger === "/"
                              ? slashPromptMeta.get(item.value)
                              : undefined;
                          return (
                            <TriggerMenuItem
                              key={item.value}
                              value={item.value}
                              label={item.label}
                              className="flex cursor-default flex-col gap-0.5 rounded-md px-2 py-1.5 text-xs outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                            >
                              <span className="font-medium">
                                {state.trigger === "/"
                                  ? `/${item.label}`
                                  : `@${item.label}`}
                              </span>
                              {meta?.description && (
                                <span className="line-clamp-1 text-[11px] text-muted-foreground">
                                  {meta.description}
                                </span>
                              )}
                            </TriggerMenuItem>
                          );
                        },
                      )
                    }
                  </TriggerMenuList>
                </TriggerMenuContent>
              </TriggerMenu>
            </TokenInput>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <DictationButton
                  disabled={isBusy}
                  onText={(transcript) => {
                    const clean = transcript.trim();
                    if (!clean) return;
                    setComposerValue((prev) => {
                      const prefix = toLabel(prev).trim();
                      return prefix ? [...prev, ` ${clean}`] : [clean];
                    });
                  }}
                />
                <span className="hidden sm:inline text-[11px] text-muted-foreground truncate">
                  Invio spedisce · @ controlli · / comandi · {copilotHint.text} chiude
                </span>
              </div>
              {isBusy ? (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={handleStop}
                >
                  <Square className="size-3" />
                  Ferma
                </Button>
              ) : (
                <Button type="submit" size="sm" disabled={!composerText.trim()}>
                  <Send className="size-3.5" />
                  Invia
                </Button>
              )}
            </div>
            </form>
            </aside>
          </PersistentOverlayLayer>,
          document.body,
        )}
    </div>
  );
}
