"use client";

import { AssistantMarkdown } from "@/components/dashboard/assistant-markdown";
import { AssistantReasoning } from "@/components/dashboard/assistant-reasoning";
import { DictationButton } from "@/components/sessions/dictation-button";
import { AssistantToolStep } from "@/components/dashboard/assistant-tool-step";
import {
  assistantModelLabel,
  type AssistantUIMessage,
} from "@/lib/assistant/message-metadata";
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
import { Textarea } from "@/components/ui/textarea";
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
} from "@/lib/ui-sdk-agent";
import { useChat } from "@ai-sdk/react";
import { elementOf } from "@ui-sdk/core/observe";
import type { StagedChange } from "@ui-sdk/react/history";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import {
  DefaultChatTransport,
  lastAssistantMessageIsCompleteWithToolCalls,
} from "ai";
import {
  Check,
  Loader2,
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
import { toast } from "sonner";

const SERVER_DB_TOOLS = new Set([
  "action_center",
  "list_positions",
  "get_position",
  "get_application",
  "list_sessions",
  "get_session",
]);

function getQuickPrompts(pathname: string): string[] {
  if (pathname.includes("/sessions/") && pathname.endsWith("/feedback")) {
    return [
      "Compila il riscontro in anteprima: buon livello React, da approfondire SQL, valutazione positiva",
      "Riassumi la preparazione della sessione prima di scrivere il riscontro",
      "Imposta la valutazione su positiva e aggiungi note di sintesi",
    ];
  }
  if (pathname.includes("/sessions/")) {
    return [
      "Riassumi checklist, domande e dettagli di questa sessione",
      "Proponi una domanda personalizzata dal CV del candidato",
      "Copia il riepilogo della sessione negli appunti",
    ];
  }
  if (pathname.includes("/applications/") && pathname.endsWith("/decision")) {
    return [
      "Riassumi i riscontri della candidatura prima della decisione",
      "Proponi una motivazione per la decisione finale in anteprima",
    ];
  }
  if (
    pathname.includes("/applications/") &&
    pathname.endsWith("/sessions/new")
  ) {
    return [
      "Imposta data, durata e intervistatori per questa sessione in anteprima",
      "Verifica i dettagli della candidatura prima di pianificare",
    ];
  }
  if (pathname.includes("/applications/")) {
    return [
      "Riassumi il percorso e i riscontri di questa candidatura",
      "Cosa manca per avanzare questo candidato?",
    ];
  }
  if (pathname.endsWith("/positions/new")) {
    return [
      "Compila in anteprima: Senior Frontend React/Next.js, assunzione interna, con una breve Job Description",
      "Suggerisci titolo e descrizione per un profilo Backend Node/PostgreSQL",
      "Compila una bozza completa e salva la posizione",
    ];
  }
  if (pathname.includes("/positions/") && pathname.endsWith("/edit")) {
    return [
      "Migliora la Job Description rendendola più chiara e sintetica",
      "Aggiorna competenze e livello di esperienza in anteprima",
    ];
  }
  if (pathname.includes("/positions/") && pathname.includes("/phases/")) {
    return [
      "Suggerisci checklist e domande per questa fase in anteprima",
      "Verifica cosa manca per completare la preparazione della fase",
    ];
  }
  if (pathname.includes("/positions/")) {
    return [
      "Riassumi lo stato di questa posizione, delle fasi e delle candidature",
      "Apri la scheda Percorso",
      "Pubblica la posizione",
    ];
  }
  if (pathname.endsWith("/positions")) {
    return [
      "Mostrami le posizioni aperte e quanti candidati hanno",
      "Filtra le posizioni visibili su questa pagina",
      "Vai a creare una nuova posizione",
    ];
  }
  if (pathname.includes("/exercises/") && pathname.endsWith("/edit")) {
    return [
      "Genera con AI una domanda snippet di codice su TypeScript",
      "Migliora titolo e descrizione dell'esercizio in anteprima",
      "Rigenera con AI la prima domanda dell'esercizio",
    ];
  }
  if (pathname.includes("/exercises/")) {
    return [
      "Vai a modificare questo esercizio",
      "Riassumi le domande e la struttura di questo esercizio",
    ];
  }
  if (pathname.includes("/exercises")) {
    return [
      "Filtra gli esercizi visibili su questa pagina",
      "Quali fasi devo ancora preparare? Aprine una per creare l'esercizio",
    ];
  }
  if (pathname.endsWith("/candidates/new") || pathname.includes("/candidates/")) {
    return [
      "Compila in anteprima i campi visibili di questa scheda candidato",
      "Cosa devo fare oggi? Riassumi le attività in sospeso",
    ];
  }
  if (pathname.endsWith("/candidates")) {
    return [
      "Cerca un candidato nell'elenco visibile",
      "Vai a creare un nuovo candidato",
      "Mostrami le candidature in attesa nelle mie azioni",
    ];
  }
  if (pathname.includes("/presets")) {
    return [
      "Compila in anteprima un preset per colloquio tecnico Senior",
      "Vai a creare un nuovo preset",
    ];
  }
  if (pathname.endsWith("/agenda")) {
    return [
      "Quali colloqui ho in programma questa settimana?",
      "Cosa devo fare oggi? Riassumi le attività in sospeso",
    ];
  }
  return [
    "Cosa devo fare oggi? Riassumi le attività in sospeso",
    "Mostrami le posizioni aperte e quanti candidati hanno",
    "Vai a creare una nuova posizione",
  ];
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

// Keep panel open state and messages alive across sibling layout boundaries
// (e.g. /dashboard/* <-> /admin/*) where AppShell remounts.
const persistedCopilotState: {
  open: boolean;
  messages: AssistantUIMessage[];
} = {
  open: false,
  messages: [],
};

const assistantTransport = new DefaultChatTransport({
  api: "/api/assistant",
  body: () => ({
    pathname: typeof window !== "undefined" ? window.location.pathname : "",
  }),
});

/**
 * Non-modal AI Copilot panel powered by UI SDK's agent bridge (`snapshot`,
 * `query`, `act`), `stageChanges` preview/revert, and `createHistory` undo.
 *
 * Marked with `data-agent-hidden` so the agent operates exclusively on the
 * underlying dashboard page and never inspects or drives its own chat UI.
 */
export function UiCopilotSheet() {
  const pathname = usePathname();
  const router = useRouter();

  const [open, setOpen] = useState(() => persistedCopilotState.open);
  const [input, setInput] = useState("");
  const [isNavigating, setIsNavigating] = useState(false);
  const [undoCheckpoints, setUndoCheckpoints] = useState<number[]>([]);
  const [redoCheckpoints, setRedoCheckpoints] = useState<number[]>([]);
  const [isUndoing, setIsUndoing] = useState(false);
  const turnStartPosRef = useRef<number | null>(null);
  const isSeekingRef = useRef(false);
  const recentUserEditsRef = useRef<string[]>([]);
  const abortControllerRef = useRef<AbortController | null>(null);
  const stoppedRef = useRef(false);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLDivElement>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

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

  // Observe manual edits between chat turns so the assistant knows what the
  // recruiter just changed by hand.
  useEffect(() => {
    const agent = getUiSdkAgent();
    if (!agent) return;

    return agent.subscribe((change) => {
      if (change.source === "agent") return;
      const label = change.label || change.ref;
      const entry = `${label} (${change.key} = ${JSON.stringify(change.value)})`;
      recentUserEditsRef.current = [
        ...recentUserEditsRef.current.slice(-4),
        entry,
      ];
    });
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
      id: "ui-copilot",
      messages: persistedCopilotState.messages,
      transport: assistantTransport,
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
        // At 6 tool calls /api/assistant forces a written answer, so one more
        // request still goes out; past that, stop as a safety net.
        return toolCount <= 6;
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
        // Server-executed DB tools stream their own output from /api/assistant.
        if (SERVER_DB_TOOLS.has(name)) {
          return;
        }

        const agent = getUiSdkAgent();
        if (!agent) {
          emitOutput({ error: "Bridge UI SDK non disponibile" });
          return;
        }

        try {
          if (name === "snapshot") {
            emitOutput(compactSnapshot(agent.snapshot()));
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

  const isBusy = status === "submitted" || status === "streaming" || isNavigating;
  const quickPrompts = useMemo(() => getQuickPrompts(pathname), [pathname]);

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

  useEffect(() => {
    persistedCopilotState.open = open;
  }, [open]);

  useEffect(() => {
    persistedCopilotState.messages = messages;
  }, [messages]);

  useEffect(() => {
    if (open) {
      scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, open]);

  const handleSend = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isBusy) return;

    stoppedRef.current = false;
    turnStartPosRef.current = getUiSdkHistory()?.position() ?? 0;
    clearError();
    const userEdits = recentUserEditsRef.current;
    recentUserEditsRef.current = [];
    const payload =
      userEdits.length > 0
        ? `${trimmed}\n\n[Modifiche manuali recenti dell'utente: ${userEdits.join("; ")}]`
        : trimmed;

    setInput("");
    void sendMessage({ text: payload });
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
    persistedCopilotState.messages = [];
    setMessages([]);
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
          '[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"], [data-sonner-toaster]',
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
      <AlertDialog open={confirmClearOpen} onOpenChange={setConfirmClearOpen}>
        <AlertDialogContent data-agent-hidden="">
          <AlertDialogHeader>
            <AlertDialogTitle>Svuotare la conversazione?</AlertDialogTitle>
            <AlertDialogDescription>
              L&apos;assistente sta ancora lavorando: la richiesta in corso
              verrà annullata e la conversazione cancellata.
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
              onClick={() => setOpen((prev) => !prev)}
            />
          }
        >
          <Sparkles className="size-4 text-primary" />
          <span className="hidden sm:inline">Assistente</span>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          Assistente AI pagina (⌘J)
        </TooltipContent>
      </Tooltip>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <aside
            ref={panelRef}
            data-agent-hidden=""
            aria-label="Assistente AI"
            style={{ viewTransitionName: "assistant-panel" }}
            className="fixed inset-y-0 right-0 z-50 flex h-dvh w-full max-w-md flex-col border-l bg-popover text-popover-foreground shadow-xl"
          >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b bg-popover px-4 py-3">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="size-4 shrink-0 text-primary" />
              <div className="min-w-0">
                <h2 className="font-heading text-sm font-semibold leading-none truncate">
                  Assistente UI
                </h2>
                <p className="mt-1 text-xs text-muted-foreground truncate">
                  Interagisce con la pagina e consulta i dati della dashboard
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {undoCheckpoints.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={isUndoing}
                  onClick={handleUndoStep}
                  title="Annulla l'ultima richiesta dell'assistente"
                >
                  <Undo2 className="size-3" />
                  Annulla ({undoCheckpoints.length})
                </Button>
              )}
              {redoCheckpoints.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon-xs"
                  disabled={isUndoing}
                  aria-label="Ripeti modifica annullata"
                  title="Ripeti modifica annullata"
                  onClick={handleRedoStep}
                >
                  <Redo2 className="size-3" />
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

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-3">
            {messages.length === 0 ? (
              <div className="flex flex-col gap-3 py-4">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Chiedimi di leggere, filtrare o compilare in anteprima i campi
                  visibili su questa pagina. Le azioni distruttive richiedono
                  sempre la tua conferma.
                </p>
                <div className="flex flex-col gap-1.5">
                  {quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handleSend(prompt)}
                      className="rounded-lg border bg-card px-3 py-2 text-left text-xs text-foreground transition-colors hover:bg-muted"
                    >
                      {prompt}
                    </button>
                  ))}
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
                        const display = isUser
                          ? part.text.split("\n\n[Modifiche manuali recenti")[0]
                          : part.text;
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
                          state?: string;
                          input?: unknown;
                          output?: unknown;
                          errorText?: string;
                        };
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
            <div ref={scrollEndRef} />
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              handleSend(input);
            }}
            className="shrink-0 border-t bg-popover p-3 flex flex-col gap-2"
          >
            <Textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  handleSend(input);
                }
              }}
              placeholder="Es. Proponi titolo e competenze per un Senior React..."
              aria-label="Messaggio per l'assistente AI"
              className="min-h-14 max-h-32 resize-none text-xs"
              disabled={isBusy}
            />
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
                  Invio spedisce · ⌘J chiude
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
        </aside>,
          document.body,
        )}
    </div>
  );
}
