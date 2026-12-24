"use client";

import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { stageChanges } from "@ui-sdk/react/history";
import {
  createDemoBridgeChannel,
  type DemoBridgeMessage,
} from "@/lib/demo/bridge";
import {
  clearDemoHighlight,
  getHighlightedAgentRef,
  getHighlightedElement,
  highlightDemoTarget,
  highlightDemoTargetAsync,
} from "@/lib/demo/highlight";
import {
  getUiSdkAgent,
  getUiSdkHistory,
  highlightAgentRefs,
} from "@/lib/ui-sdk-agent";

function readPersonaEmail(): string | undefined {
  if (typeof document === "undefined") return undefined;
  const email = document.querySelector<HTMLElement>("[data-demo-persona-email]")
    ?.dataset.demoPersonaEmail;
  return email || undefined;
}

function isPopupPickerTrigger(el: HTMLElement): boolean {
  return Boolean(
    el.matches(
      '[role="combobox"], [aria-haspopup="listbox"], [aria-haspopup="menu"]',
    ) ||
      el.querySelector(
        '[role="combobox"], [aria-haspopup="listbox"], [aria-haspopup="menu"]',
      ),
  );
}

/** The candidate's exercise page: the guide only refreshes it, the app window stays the one it drives. */
const isCandidatePage = (pathname: string) =>
  /^\/recruiting\/(?!positions\/)[^/]+$/.test(pathname);

/**
 * Listens for navigation, refresh, and progressive auto-highlight commands
 * sent by the /demo companion window in POC mode. When a highlighted target
 * is clicked or changed in the app, reports `target-interacted` back so the
 * guide can automatically advance to the next control.
 */
export function DemoBridgeListener() {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const isGuide = pathname === "/demo";
  const isCandidate = isCandidatePage(pathname);
  const pathnameRef = useRef(pathname);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const activeTargetRef = useRef<{
    label: string;
    stepIndex?: number;
    persistent?: boolean;
    found: boolean;
  } | null>(null);
  const observerRef = useRef<MutationObserver | null>(null);
  const pendingCheckTimerRef = useRef<number | null>(null);
  const submitCheckTimerRef = useRef<number | null>(null);
  const stopWatcherRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    pathnameRef.current = pathname;
    stopWatcherRef.current?.();
    activeTargetRef.current = null;
    clearDemoHighlight();
    if (isGuide || isCandidate) return;
    channelRef.current?.postMessage({
      type: "location",
      pathname,
      search: window.location.search,
      personaEmail: readPersonaEmail(),
    } satisfies DemoBridgeMessage);
  }, [pathname, params, isGuide, isCandidate]);

  useEffect(() => {
    if (!isCandidate) return;
    const channel = createDemoBridgeChannel();
    if (!channel) return;
    channel.addEventListener(
      "message",
      (event: MessageEvent<DemoBridgeMessage>) => {
        if (event.data?.type === "refresh") window.location.reload();
      },
    );
    return () => channel.close();
  }, [isCandidate]);

  useEffect(() => {
    if (isGuide || isCandidate) return;
    const channel = createDemoBridgeChannel();
    if (!channel) return;
    channelRef.current = channel;

    const clearSubmitCheck = () => {
      if (submitCheckTimerRef.current !== null) {
        window.clearTimeout(submitCheckTimerRef.current);
        submitCheckTimerRef.current = null;
      }
    };

    const stopWatching = () => {
      if (pendingCheckTimerRef.current !== null) {
        window.clearTimeout(pendingCheckTimerRef.current);
        pendingCheckTimerRef.current = null;
      }
      clearSubmitCheck();
      observerRef.current?.disconnect();
      observerRef.current = null;
    };
    stopWatcherRef.current = stopWatching;

    const startHighlight = (
      label: string,
      stepIndex?: number,
      persistent?: boolean,
      caption?: string,
    ) => {
      stopWatching();
      const foundSync = highlightDemoTarget(label, { stepIndex, caption });
      activeTargetRef.current = { label, stepIndex, persistent, found: foundSync };

      const publishResult = (found: boolean) => {
        channel.postMessage({
          type: "highlight-result",
          label,
          found,
        } satisfies DemoBridgeMessage);
      };

      if (foundSync) {
        publishResult(true);
        return;
      }

      // Try async agent.query() fallback for pages with >100 UI SDK controls.
      void highlightDemoTargetAsync(label, { stepIndex, caption }).then(
        (foundAsync) => {
          const active = activeTargetRef.current;
          if (!active || active.label !== label) return;
          if (foundAsync) {
            active.found = true;
            stopWatching();
            publishResult(true);
            return;
          }
          publishResult(false);

          // If the element isn't mounted yet (e.g. a dialog or async AI result),
          // keep watching the DOM while persistent until matched, cleared, or superseded.
          if (persistent && typeof MutationObserver !== "undefined") {
            const observer = new MutationObserver(() => {
              if (pendingCheckTimerRef.current !== null) return;
              pendingCheckTimerRef.current = window.setTimeout(() => {
                pendingCheckTimerRef.current = null;
                const currentActive = activeTargetRef.current;
                if (
                  !currentActive ||
                  currentActive.label !== label ||
                  currentActive.found
                ) {
                  stopWatching();
                  return;
                }
                const matched = highlightDemoTarget(label, {
                  stepIndex,
                  caption,
                });
                if (matched) {
                  currentActive.found = true;
                  stopWatching();
                  publishResult(true);
                }
              }, 120);
            });
            observer.observe(document.body, {
              childList: true,
              subtree: true,
              attributes: true,
              attributeFilter: ["hidden", "data-state", "aria-hidden", "open"],
            });
            observerRef.current = observer;
          }
        },
      );
    };

    const completeInteraction = (label: string) => {
      activeTargetRef.current = null;
      stopWatching();
      clearDemoHighlight();
      channel.postMessage({
        type: "target-interacted",
        label,
      } satisfies DemoBridgeMessage);
    };

    // Observe real UI SDK value/checked/pressed commits so clicking a Select
    // or Combobox trigger to open the menu does not prematurely advance.
    const unsubscribeAgent = getUiSdkAgent()?.subscribe((change) => {
      const active = activeTargetRef.current;
      if (!active || !active.found) return;
      const highlightedRef = getHighlightedAgentRef();
      if (!highlightedRef || change.ref !== highlightedRef) return;
      if (change.key === "open") return;
      completeInteraction(active.label);
    });

    const onDocumentInteract = (event: Event) => {
      const active = activeTargetRef.current;
      if (!active || !active.found) return;
      const highlighted = getHighlightedElement();
      if (!highlighted) return;
      const targetNode = event.target;
      if (!(targetNode instanceof Node)) return;

      const interacted =
        highlighted === targetNode || highlighted.contains(targetNode);

      if (!interacted) return;

      if (
        event.type === "click" &&
        highlighted.matches(":disabled, [aria-disabled='true']")
      ) {
        return;
      }

      // For UI SDK Selects/Comboboxes, wait for an actual committed value
      // change via agent.subscribe() instead of advancing on trigger click.
      if (
        event.type === "click" &&
        getHighlightedAgentRef() &&
        isPopupPickerTrigger(highlighted)
      ) {
        return;
      }

      if (
        event.type === "click" &&
        highlighted.matches('button[type="submit"], input[type="submit"]')
      ) {
        const form = highlighted.closest("form");
        if (form) {
          const expectedLabel = active.label;
          clearSubmitCheck();
          submitCheckTimerRef.current = window.setTimeout(() => {
            submitCheckTimerRef.current = null;
            if (activeTargetRef.current?.label !== expectedLabel) return;
            if (form.querySelector('[aria-invalid="true"]')) return;
            completeInteraction(expectedLabel);
          }, 120);
          return;
        }
      }

      completeInteraction(active.label);
    };

    const onMessage = (event: MessageEvent<DemoBridgeMessage>) => {
      const msg = event.data;
      if (!msg || typeof msg !== "object") return;

      if (msg.type === "ping") {
        channel.postMessage({
          type: "pong",
          id: msg.id,
          pathname: pathnameRef.current,
          search: window.location.search,
          personaEmail: readPersonaEmail(),
        } satisfies DemoBridgeMessage);
        return;
      }

      if (msg.type === "highlight" && typeof msg.label === "string") {
        startHighlight(msg.label, msg.stepIndex, msg.persistent, msg.caption);
        return;
      }

      if (msg.type === "clear-highlight") {
        stopWatching();
        activeTargetRef.current = null;
        clearDemoHighlight();
        return;
      }

      if (msg.type === "undo-demo") {
        const history = getUiSdkHistory();
        if (history) {
          void history.undoSource("agent");
        }
        return;
      }

      if (msg.type === "act" && Array.isArray(msg.steps)) {
        const agent = getUiSdkAgent();
        if (!agent) {
          channel.postMessage({
            type: "act-result",
            id: msg.id,
            ok: false,
            error: "Bridge UI SDK non disponibile",
          } satisfies DemoBridgeMessage);
          return;
        }
        void (async () => {
          try {
            if (msg.mode === "stage") {
              const staged = await stageChanges(
                agent,
                msg.steps.map((step) => ({
                  ref: step.ref,
                  value: step.args?.[0],
                })),
              );
              const refs = staged.applied.map((item) => item.ref);
              if (refs.length > 0) highlightAgentRefs(refs);
              channel.postMessage({
                type: "act-result",
                id: msg.id,
                ok: staged.applied.length > 0,
                error:
                  staged.applied.length > 0
                    ? undefined
                    : "Nessun controllo corrispondente trovato nella pagina",
              } satisfies DemoBridgeMessage);
              return;
            }
            const result = await agent.act({
              steps: msg.steps.map((step) => ({
                ref: step.ref,
                action: step.action,
                ...(step.args ? { args: step.args } : {}),
              })),
            });
            const changedRefs = result.steps
              .filter((step) => (step.changes?.length ?? 0) > 0)
              .map((step) => step.ref);
            if (changedRefs.length > 0) highlightAgentRefs(changedRefs);
            channel.postMessage({
              type: "act-result",
              id: msg.id,
              ok: result.ok,
              error: result.error?.message,
            } satisfies DemoBridgeMessage);
          } catch (err) {
            channel.postMessage({
              type: "act-result",
              id: msg.id,
              ok: false,
              error:
                err instanceof Error
                  ? err.message
                  : "Errore durante l'esecuzione automatica",
            } satisfies DemoBridgeMessage);
          }
        })();
        return;
      }

      if (msg.type === "navigate" && typeof msg.href === "string") {
        // Only allow same-origin relative paths.
        if (!msg.href.startsWith("/") || msg.href.startsWith("//")) return;
        window.focus();
        if (msg.hardReload) {
          window.location.assign(msg.href);
        } else {
          router.push(msg.href as Route);
        }
        return;
      }

      if (msg.type === "refresh") {
        if (
          msg.fallbackHref &&
          msg.fallbackHref.startsWith("/") &&
          !msg.fallbackHref.startsWith("//") &&
          (pathnameRef.current.startsWith("/dashboard/applications/") ||
            pathnameRef.current.startsWith("/dashboard/sessions/") ||
            pathnameRef.current.startsWith("/dashboard/candidates/") ||
            pathnameRef.current.startsWith("/dashboard/positions/hr-demo-"))
        ) {
          window.location.assign(msg.fallbackHref);
        } else {
          window.location.reload();
        }
      }
    };

    const onPersona = (event: Event) => {
      const detail =
        event instanceof CustomEvent && typeof event.detail === "string"
          ? event.detail
          : readPersonaEmail();
      channel.postMessage({
        type: "location",
        pathname: pathnameRef.current,
        search: window.location.search,
        personaEmail: detail,
      } satisfies DemoBridgeMessage);
    };

    const onPageHide = () => {
      channel.postMessage({ type: "disconnect" } satisfies DemoBridgeMessage);
    };

    channel.addEventListener("message", onMessage);
    document.addEventListener("click", onDocumentInteract, true);
    document.addEventListener("change", onDocumentInteract, true);
    window.addEventListener("dr-demo-persona", onPersona);
    window.addEventListener("pagehide", onPageHide);
    channel.postMessage({
      type: "location",
      pathname: pathnameRef.current,
      search: window.location.search,
      personaEmail: readPersonaEmail(),
    } satisfies DemoBridgeMessage);

    return () => {
      unsubscribeAgent?.();
      stopWatching();
      activeTargetRef.current = null;
      clearDemoHighlight();
      document.removeEventListener("click", onDocumentInteract, true);
      document.removeEventListener("change", onDocumentInteract, true);
      window.removeEventListener("dr-demo-persona", onPersona);
      window.removeEventListener("pagehide", onPageHide);
      channel.removeEventListener("message", onMessage);
      channel.postMessage({ type: "disconnect" } satisfies DemoBridgeMessage);
      channel.close();
      if (channelRef.current === channel) {
        channelRef.current = null;
      }
    };
  }, [router, isGuide, isCandidate]);

  return null;
}
