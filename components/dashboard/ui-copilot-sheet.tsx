"use client";

import { AssistantComposer } from "@/components/dashboard/assistant-composer";
import { AssistantMessage } from "@/components/dashboard/assistant-message";
import { AssistantOverlayLayer } from "@/components/dashboard/assistant-overlay-layer";
import { AssistantPanelHeader } from "@/components/dashboard/assistant-panel-header";
import { AssistantStagedBar } from "@/components/dashboard/assistant-staged-bar";
import { AssistantSuggestions } from "@/components/dashboard/assistant-suggestions";
import { subscribeCopilotToggle } from "@/components/dashboard/copilot-events";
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
import { useAgentUndo } from "@/hooks/use-agent-undo";
import {
  useAssistantPage,
  type ManualChange,
} from "@/hooks/use-assistant-page";
import {
  buildFollowUpPrompts,
  getVerifiedQuickPrompts,
  type PromptSuggestion,
} from "@/lib/assistant/follow-up-prompts";
import type { AssistantUIMessage } from "@/lib/assistant/message-metadata";
import { runPageTool } from "@/lib/assistant/page-tools";
import { busyLabelOf } from "@/lib/assistant/tool-label";
import { ASSISTANT_SERVER_TOOL_NAMES } from "@/lib/assistant/tool-names";
import { getUiSdkAgent, getUiSdkHistory } from "@/lib/ui-sdk-agent";
import { useChat } from "@ai-sdk/react";
import { useShortcut, useShortcutHint } from "@ui-sdk/react/shortcuts";
import {
  createTokenInputController,
  type TokenInputValue,
} from "@ui-sdk/react/token-input";
import {
  DefaultChatTransport,
  lastAssistantMessageIsCompleteWithToolCalls,
} from "ai";
import { ArrowDown, Loader2, RotateCcw, Sparkles } from "lucide-react";
import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

const outboundManualChangesByViewer = new Map<string, ManualChange[]>();
const lastTurnPathnameByViewer = new Map<string, string>();

function drainOutboundManualChanges(viewer: string): ManualChange[] {
  const changes = outboundManualChangesByViewer.get(viewer) ?? [];
  outboundManualChangesByViewer.delete(viewer);
  return changes;
}

/**
 * Non-modal AI Copilot panel powered by UI SDK's agent bridge (`snapshot`,
 * `query`, `act`), `stageChanges` preview/revert, and `createHistory` undo.
 *
 * Marked with `data-agent-hidden` so the agent operates exclusively on the
 * underlying dashboard page and never inspects or drives its own chat UI.
 */
export function UiCopilotSheet({ viewer }: { viewer: string }) {
  const pendingManualChangesRef = useRef<Map<string, ManualChange>>(new Map());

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
  const abortControllerRef = useRef<AbortController | null>(null);
  const stoppedRef = useRef(false);
  const panelRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLDivElement>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [lastTurnPathname, setLastTurnPathname] = useState<string | null>(null);
  const copilotHint = useShortcutHint("mod+j");

  const { sessions, staged, stage, accept, revertLast, revertAll } =
    useAgentStagedChanges();
  const agentUndo = useAgentUndo(() => {
    if (staged) accept();
  });
  const { forget: forgetAgentEdits } = agentUndo;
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
    forgetAgentEdits();
  }, [pathname, accept, viewer, forgetAgentEdits]);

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

      // Server-executed tools stream their own output from /api/assistant.
      if (ASSISTANT_SERVER_TOOL_NAMES.has(toolCall.toolName)) return;

      const agent = getUiSdkAgent();
      if (!agent) {
        emitOutput({ error: "Bridge UI SDK non disponibile" });
        return;
      }

      await runPageTool(
        agent,
        toolCall,
        {
          isStopped: () => stoppedRef.current,
          push: (path) => router.push(path as Route),
          setNavigating: setIsNavigating,
          stage: (summary, changes) => stageRef.current(summary, changes),
          abortControllerRef,
        },
        emitOutput,
      );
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

  const isBusy =
    status === "submitted" || status === "streaming" || isNavigating;

  // The user's own edits wait here for the next turn
  const queueManualChange = useCallback((change: ManualChange) => {
    pendingManualChangesRef.current.set(`${change.ref}:${change.key}`, change);
  }, []);
  const { pageControls, mentionableControls } = useAssistantPage({
    inDashboard,
    panelOpen,
    pathname,
    isBusy,
    staged,
    onManualChange: queueManualChange,
  });

  const quickPrompts = useMemo(
    () => getVerifiedQuickPrompts(pathname, pageControls),
    [pathname, pageControls],
  );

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

  const busyLabel = useMemo(
    () => busyLabelOf(messages, status, isNavigating),
    [isNavigating, messages, status],
  );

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
    forgetAgentEdits();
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
        document.querySelector(
          '[role="dialog"][aria-modal="true"], [role="alertdialog"]',
        )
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

  useShortcut("mod+z", () => void agentUndo.undo("keyboard"), {
    allowInInput: false,
    layer: () => panelRef.current,
    when: () =>
      panelOpen && !agentUndo.isUndoing && agentUndo.summary.count > 0,
    description:
      "Annulla le modifiche dell'assistente preservando quelle manuali",
  });

  const handleRevertLastStaged = () =>
    agentUndo.whileSeeking(async () => {
      await revertLast();
      toast.success("Ultima anteprima AI ripristinata");
    });

  const handleRevertAllStaged = () =>
    agentUndo.whileSeeking(async () => {
      await revertAll();
      toast.success("Tutte le anteprime AI ripristinate");
    });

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
          <AssistantOverlayLayer>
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
              <AssistantPanelHeader
                undoSummary={agentUndo.summary}
                isUndoing={agentUndo.isUndoing}
                canClear={messages.length > 0}
                onUndo={() => void agentUndo.undo("mouse")}
                onClear={() => {
                  if (isBusy) {
                    setConfirmClearOpen(true);
                  } else {
                    void clearConversation();
                  }
                }}
                onClose={() => setOpen(false)}
              />

              {staged && (
                <AssistantStagedBar
                  staged={staged}
                  requests={sessions.length}
                  pathname={pathname}
                  onKeep={accept}
                  onRevertLast={() => void handleRevertLastStaged()}
                  onRevertAll={() => void handleRevertAllStaged()}
                />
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
                          Chiedimi di leggere, filtrare o compilare in anteprima
                          i campi visibili su questa pagina. Le azioni
                          distruttive richiedono sempre la tua conferma.
                        </p>
                        <AssistantSuggestions
                          suggestions={quickPrompts}
                          onPick={handleSuggestionClick}
                        />
                      </div>
                    ) : (
                      messages.map((message) => (
                        <AssistantMessage
                          key={message.id}
                          message={message}
                          isBusy={isBusy}
                        />
                      ))
                    )}

                    {!isBusy && !error && followUps.prompts.length > 0 && (
                      <div
                        aria-label={followUps.heading || "Prossimi passi"}
                        className="mt-1 flex flex-col gap-1.5 border-t border-border/60 pt-2.5"
                      >
                        <span className="text-[11px] font-medium text-muted-foreground">
                          {followUps.heading}
                        </span>
                        <AssistantSuggestions
                          compact
                          suggestions={followUps.prompts}
                          onPick={handleSuggestionClick}
                        />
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
                          {error.message ||
                            "Errore durante la richiesta all'assistente."}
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

              <AssistantComposer
                controller={composerController}
                value={composerValue}
                onValueChange={setComposerValue}
                quickPrompts={quickPrompts}
                mentionableControls={mentionableControls}
                isBusy={isBusy}
                closeHint={copilotHint.text}
                onSend={handleSend}
                onStop={() => void handleStop()}
              />
            </aside>
          </AssistantOverlayLayer>,
          document.body,
        )}
    </div>
  );
}
