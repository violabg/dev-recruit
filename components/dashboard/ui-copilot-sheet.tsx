"use client";

import { AssistantMarkdown } from "@/components/dashboard/assistant-markdown";
import { AssistantPlanCard } from "@/components/dashboard/assistant-plan-card";
import { AssistantReasoning } from "@/components/dashboard/assistant-reasoning";
import {
  ChatLog,
  ChatLogJump,
  ChatLogViewport,
  PromptComposer,
  PromptComposerInput,
} from "@/components/dashboard/copilot-parts";
import { subscribeCopilotToggle } from "@/components/dashboard/copilot-events";
import { type PromptHistoryEntry } from "@/components/dashboard/copilot-primitives";
import { DictationButton } from "@/components/notes/dictation-button";
import { AssistantToolStep } from "@/components/dashboard/assistant-tool-step";
import {
  buildFollowUpPrompts,
  EMPTY_PAGE_CONTROLS,
  findFirstPlaceholderRange,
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
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAgentStagedChanges } from "@/hooks/use-agent-staged-changes";
import {
  getUiSdkAgent,
  getUiSdkHistory,
  highlightAgentRefs,
  subscribeAgentApprovalPending,
} from "@/lib/ui-sdk-agent";
import { useChat } from "@ai-sdk/react";
import { bindPersistentLayer } from "@ui-sdk/core";
import { elementOf } from "@ui-sdk/core/observe";
import type { StagedChange } from "@ui-sdk/react/history";
import { useShortcut, useShortcutHint } from "@ui-sdk/react/shortcuts";
import {
  textFieldAdapter,
  TriggerMenu,
  TriggerMenuContent,
  TriggerMenuEmpty,
  TriggerMenuItem,
  TriggerMenuList,
  TriggerMenuStatus,
  type TextEditorAdapter,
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
  Redo2,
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
import { toast } from "@/components/ui/toast";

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
    description: "Mostra i colloqui in programma",
    prompt: "Quali colloqui ho in programma?",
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
    case "get_application":
      return "Dettaglio candidatura";
    case "list_sessions":
      return "Ricerca sessioni";
    case "get_session":
      return "Dettaglio sessione";
    case "search_candidates":
      return "Ricerca candidati";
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

export function UiCopilotSheet({ viewer }: { viewer: string }) {
  const assistantTransport = useMemo(() => new DefaultChatTransport({
    api: "/api/assistant",
    body: () => ({ viewer, pathname: window.location.pathname }),
  }), [viewer]);
  const pathname = usePathname();
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [isNavigating, setIsNavigating] = useState(false);
  const [undoCheckpoints, setUndoCheckpoints] = useState<number[]>([]);
  const [redoCheckpoints, setRedoCheckpoints] = useState<number[]>([]);
  const [isUndoing, setIsUndoing] = useState(false);
  const turnStartPosRef = useRef<number | null>(null);
  const isSeekingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const stoppedRef = useRef(false);
  const panelRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [composerEditor, setComposerEditor] = useState<TextEditorAdapter>();
  const [triggerMenuOpen, setTriggerMenuOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [pageControls, setPageControls] =
    useState<PageControlsSnapshot>(EMPTY_PAGE_CONTROLS);
  const [mentionableControls, setMentionableControls] = useState<string[]>([]);
  const [lastTurnPathname, setLastTurnPathname] = useState<string | null>(
    null,
  );
  const copilotHint = useShortcutHint("mod+j");
  const undoHint = useShortcutHint("mod+z");
  const redoHint = useShortcutHint("mod+shift+z mod+y");

  const { sessions, staged, stage, accept, revertLast, revertAll } =
    useAgentStagedChanges();
  const stageRef = useRef(stage);

  useEffect(() => {
    stageRef.current = stage;
  }, [stage]);

  const prevPathnameRef = useRef(pathname);

  // Clear stale per-page staged previews and undo checkpoints when navigating
  // to a different route where previous form controls are no longer mounted.
  useEffect(() => {
    if (prevPathnameRef.current === pathname) return;
    prevPathnameRef.current = pathname;
    accept();
    setUndoCheckpoints([]);
    setRedoCheckpoints([]);
    getUiSdkHistory()?.clear();
  }, [pathname, accept]);

  useShortcut("mod+j", () => setOpen((prev) => !prev), {
    description: "Apri o chiudi l'assistente AI",
  });

  useEffect(() => {
    return subscribeCopilotToggle(() => setOpen((prev) => !prev));
  }, []);

  // Record one undo checkpoint per assistant request whenever the agent
  // mutates controls, so Annulla / Ripeti step one request at a time.
  useEffect(() => {
    const history = getUiSdkHistory();
    if (!history) return;

    const onHistoryChange = () => {
      if (isSeekingRef.current) return;
      const pos = history.position();
      const entries = history.entries();
      const latest = entries[pos - 1];
      if (!latest || latest.source !== "agent" || latest.reverted) return;

      const startPos = turnStartPosRef.current;
      if (startPos !== null && pos > startPos) {
        setUndoCheckpoints((prev) =>
          prev[prev.length - 1] === startPos ? prev : [...prev, startPos],
        );
        setRedoCheckpoints([]);
      }
    };

    const unsubscribe = history.subscribe(onHistoryChange);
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

            emitOutput(navigatedTo ? { ...output, navigatedTo } : output);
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

  useEffect(() => () => {
    stoppedRef.current = true;
    abortControllerRef.current?.abort();
    getUiSdkHistory()?.clear();
    void stop();
  }, [stop]);

  const isBusy = status === "submitted" || status === "streaming" || isNavigating;

  // Refresh the snapshot of mounted, enabled controls and form titles on the
  // active page when the panel opens, the route changes, staged previews change,
  // an assistant turn completes, or the user edits a form input in <main>.
  useEffect(() => {
    if (!open) return;

    const scan = () => {
      const agent = getUiSdkAgent();
      const rawSnapshot = agent?.snapshot();
      const next = readPageControls(rawSnapshot);
      setPageControls((prev) => (samePageControls(prev, next) ? prev : next));

      const labels: string[] = [];
      const seen = new Set<string>();
      for (const entry of rawSnapshot ?? []) {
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

    const t0 = window.setTimeout(scan, 0);
    const t1 = window.setTimeout(scan, 250);
    const t2 = window.setTimeout(scan, 900);

    let inputTimer: number | null = null;
    const onFormChange = () => {
      if (inputTimer !== null) window.clearTimeout(inputTimer);
      inputTimer = window.setTimeout(scan, 250);
    };

    const mainEl = document.querySelector("main");
    mainEl?.addEventListener("input", onFormChange, true);
    mainEl?.addEventListener("change", onFormChange, true);

    return () => {
      window.clearTimeout(t0);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      if (inputTimer !== null) window.clearTimeout(inputTimer);
      mainEl?.removeEventListener("input", onFormChange, true);
      mainEl?.removeEventListener("change", onFormChange, true);
    };
  }, [open, pathname, isBusy, staged]);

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
        insert: (item) =>
          slashPromptMeta.get(item.value)?.prompt ?? `/${item.label} `,
      },
    ];

    if (controlItems.length > 0) {
      triggers.push({
        char: "@",
        type: "mention",
        spaces: 2,
        maxVisible: 12,
        items: controlItems,
        insert: (item) => `"${item.label}" `,
      });
    }

    return triggers;
  }, [mentionableControls, quickPrompts, slashPromptMeta]);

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

  const promptHistory = useMemo<PromptHistoryEntry[]>(() => {
    const entries: PromptHistoryEntry[] = [];
    for (const message of messages) {
      if (message.role !== "user") continue;
      const text = message.parts
        .filter((part): part is { type: "text"; text: string } => part.type === "text")
        .map((part) => part.text)
        .join("\n")
        .trim();
      if (text) {
        entries.push({ id: message.id, text });
      }
    }
    return entries;
  }, [messages]);

  const handleSend = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isBusy) return;

    stoppedRef.current = false;
    turnStartPosRef.current = getUiSdkHistory()?.position() ?? 0;
    clearError();
    setInput("");
    void sendMessage({ text: trimmed });
  };

  const handleSuggestionClick = (suggestion: PromptSuggestion) => {
    if (isBusy) return;
    if (suggestion.mode === "send") {
      handleSend(suggestion.prompt);
      return;
    }

    setInput(suggestion.prompt);
    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      const range = findFirstPlaceholderRange(suggestion.prompt);
      if (range) {
        el.setSelectionRange(range.start, range.end);
      } else {
        const end = suggestion.prompt.length;
        el.setSelectionRange(end, end);
      }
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
    setInput("");
    setMessages([]);
    setLastTurnPathname(null);
    setUndoCheckpoints([]);
    setRedoCheckpoints([]);
    getUiSdkHistory()?.clear();
  };

  // Close the panel on a real click outside it. The toggle button, the clear
  // confirmation and any page dialog or popup (which the assistant may be
  // filling) do not count as outside.
  useEffect(() => {
    if (!open || confirmClearOpen) return;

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
  }, [open, confirmClearOpen]);

  const handleUndoStep = async () => {
    const history = getUiSdkHistory();
    if (!history || undoCheckpoints.length === 0) return;
    const targetPos = undoCheckpoints[undoCheckpoints.length - 1];
    const currentPos = history.position();
    setIsUndoing(true);
    isSeekingRef.current = true;
    try {
      await history.seek(targetPos);
      if (staged) {
        accept();
      }
      setUndoCheckpoints((prev) => prev.slice(0, -1));
      setRedoCheckpoints((prev) => [...prev, currentPos]);
      toast.success("Ultima richiesta dell'assistente annullata");
    } finally {
      isSeekingRef.current = false;
      setIsUndoing(false);
    }
  };

  const handleRedoStep = async () => {
    const history = getUiSdkHistory();
    if (!history || redoCheckpoints.length === 0) return;
    const targetPos = redoCheckpoints[redoCheckpoints.length - 1];
    const currentPos = history.position();
    setIsUndoing(true);
    isSeekingRef.current = true;
    try {
      await history.seek(targetPos);
      setRedoCheckpoints((prev) => prev.slice(0, -1));
      setUndoCheckpoints((prev) => [...prev, currentPos]);
      toast.success("Richiesta ripristinata");
    } finally {
      isSeekingRef.current = false;
      setIsUndoing(false);
    }
  };

  useShortcut("mod+z", () => void handleUndoStep(), {
    allowInInput: false,
    layer: () => panelRef.current,
    when: () => open && !isUndoing && undoCheckpoints.length > 0,
    description: "Annulla ultima richiesta dell'assistente",
  });

  useShortcut("mod+shift+z mod+y", () => void handleRedoStep(), {
    allowInInput: false,
    layer: () => panelRef.current,
    when: () => open && !isUndoing && redoCheckpoints.length > 0,
    description: "Ripeti richiesta dell'assistente",
  });

  const handleRevertLastStaged = async () => {
    isSeekingRef.current = true;
    try {
      await revertLast();
      setUndoCheckpoints((prev) => prev.slice(0, -1));
      toast.success("Ultima anteprima AI ripristinata");
    } finally {
      isSeekingRef.current = false;
    }
  };

  const handleRevertAllStaged = async () => {
    isSeekingRef.current = true;
    try {
      await revertAll();
      setUndoCheckpoints([]);
      setRedoCheckpoints([]);
      toast.success("Tutte le anteprime AI ripristinate");
    } finally {
      isSeekingRef.current = false;
    }
  };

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
              {undoCheckpoints.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isUndoing}
                  aria-keyshortcuts={undoHint.ariaKeyshortcuts}
                  onClick={handleUndoStep}
                  title={`Annulla l'ultima richiesta dell'assistente (${undoHint.text})`}
                >
                  <Undo2 className="size-3.5" />
                  Annulla ({undoCheckpoints.length})
                </Button>
              )}
              {redoCheckpoints.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  disabled={isUndoing}
                  aria-label="Ripeti modifica annullata"
                  aria-keyshortcuts={redoHint.ariaKeyshortcuts}
                  title={`Ripeti modifica annullata (${redoHint.text})`}
                  onClick={handleRedoStep}
                >
                  <Redo2 className="size-3.5" />
                </Button>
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
                    Anteprima AI · {sessions.length}{" "}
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

          <ChatLog className="relative flex min-h-0 flex-1 flex-col">
            <ChatLogViewport
              aria-label="Cronologia conversazione assistente"
              className="min-h-0 flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-3 outline-none"
            >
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
            </ChatLogViewport>
            <ChatLogJump
              aria-label="Vai all'ultimo messaggio"
              render={
                <Button
                  type="button"
                  size="xs"
                  variant="secondary"
                  className="absolute bottom-3 left-1/2 -translate-x-1/2 shadow-md border data-unseen:bg-primary data-unseen:text-primary-foreground"
                />
              }
            >
              <ArrowDown className="size-3" aria-hidden="true" />
              Ultimo messaggio
            </ChatLogJump>
          </ChatLog>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              handleSend(input);
            }}
            className="shrink-0 border-t bg-popover p-3 flex flex-col gap-2"
          >
            <PromptComposer
              value={input}
              onValueChange={setInput}
              history={promptHistory}
              onSend={handleSend}
              disabled={isBusy}
              menuOpen={triggerMenuOpen}
            >
              <TriggerMenu
                editor={composerEditor}
                triggers={composerTriggers}
                onOpenChange={setTriggerMenuOpen}
              >
                <PromptComposerInput
                  ref={(el) => {
                    textareaRef.current = el;
                    if (el && composerEditor?.element !== el) {
                      setComposerEditor(textFieldAdapter(el));
                    }
                  }}
                  placeholder="Scrivi una richiesta o usa la dettatura…"
                  aria-label="Messaggio per l'assistente AI"
                  className="flex field-sizing-content min-h-14 max-h-32 w-full resize-none rounded-lg border border-input bg-transparent px-2.5 py-2 text-xs transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 dark:bg-input/30 dark:disabled:bg-input/80"
                />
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
            </PromptComposer>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <DictationButton
                  disabled={isBusy}
                  onText={(transcript) => {
                    const clean = transcript.trim();
                    if (!clean) return;
                    setInput((prev) =>
                      prev.trim() ? `${prev.trim()} ${clean}` : clean,
                    );
                  }}
                />
                <span className="hidden sm:inline text-[11px] text-muted-foreground truncate">
                  Invio spedisce · / comandi · {copilotHint.text} chiude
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
                <Button type="submit" size="sm" disabled={!input.trim()}>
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
