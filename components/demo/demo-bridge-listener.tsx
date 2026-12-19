"use client";

import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import {
  createDemoBridgeChannel,
  type DemoBridgeMessage,
} from "@/lib/demo/bridge";
import {
  clearDemoHighlight,
  getHighlightedElement,
  highlightDemoTarget,
} from "@/lib/demo/highlight";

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
  const pathnameRef = useRef(pathname);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const activeTargetRef = useRef<{
    label: string;
    stepIndex?: number;
    persistent?: boolean;
    found: boolean;
  } | null>(null);
  const observerRef = useRef<MutationObserver | null>(null);
  const stopWatcherRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    pathnameRef.current = pathname;
    stopWatcherRef.current?.();
    activeTargetRef.current = null;
    clearDemoHighlight();
    if (isGuide) return;
    channelRef.current?.postMessage({
      type: "location",
      pathname,
      search: window.location.search,
    } satisfies DemoBridgeMessage);
  }, [pathname, params, isGuide]);

  useEffect(() => {
    if (isGuide) return;
    const channel = createDemoBridgeChannel();
    if (!channel) return;
    channelRef.current = channel;

    const stopWatching = () => {
      observerRef.current?.disconnect();
      observerRef.current = null;
    };
    stopWatcherRef.current = stopWatching;

    const startHighlight = (
      label: string,
      stepIndex?: number,
      persistent?: boolean,
    ) => {
      stopWatching();
      const found = highlightDemoTarget(label, { stepIndex });
      activeTargetRef.current = { label, stepIndex, persistent, found };
      channel.postMessage({
        type: "highlight-result",
        label,
        found,
      } satisfies DemoBridgeMessage);

      // If the element isn't mounted yet (e.g. a dialog or async AI result),
      // watch the DOM for up to 15s and highlight it as soon as it appears.
      if (!found && persistent && typeof MutationObserver !== "undefined") {
        let timer = 0;
        const observer = new MutationObserver(() => {
          const active = activeTargetRef.current;
          if (!active || active.label !== label || active.found) {
            stopWatching();
            return;
          }
          const matched = highlightDemoTarget(label, { stepIndex });
          if (matched) {
            active.found = true;
            window.clearTimeout(timer);
            stopWatching();
            channel.postMessage({
              type: "highlight-result",
              label,
              found: true,
            } satisfies DemoBridgeMessage);
          }
        });
        observer.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["hidden", "data-state", "aria-hidden"],
        });
        observerRef.current = observer;
        timer = window.setTimeout(() => {
          stopWatching();
        }, 15000);
      }
    };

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

      const label = active.label;
      activeTargetRef.current = null;
      stopWatching();
      clearDemoHighlight();
      channel.postMessage({
        type: "target-interacted",
        label,
      } satisfies DemoBridgeMessage);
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
        } satisfies DemoBridgeMessage);
        return;
      }

      if (msg.type === "highlight" && typeof msg.label === "string") {
        startHighlight(msg.label, msg.stepIndex, msg.persistent);
        return;
      }

      if (msg.type === "clear-highlight") {
        stopWatching();
        activeTargetRef.current = null;
        clearDemoHighlight();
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

    const onPageHide = () => {
      channel.postMessage({ type: "disconnect" } satisfies DemoBridgeMessage);
    };

    channel.addEventListener("message", onMessage);
    document.addEventListener("click", onDocumentInteract, true);
    document.addEventListener("change", onDocumentInteract, true);
    window.addEventListener("pagehide", onPageHide);
    channel.postMessage({
      type: "location",
      pathname: pathnameRef.current,
      search: window.location.search,
    } satisfies DemoBridgeMessage);

    return () => {
      stopWatching();
      activeTargetRef.current = null;
      clearDemoHighlight();
      document.removeEventListener("click", onDocumentInteract, true);
      document.removeEventListener("change", onDocumentInteract, true);
      window.removeEventListener("pagehide", onPageHide);
      channel.removeEventListener("message", onMessage);
      channel.postMessage({ type: "disconnect" } satisfies DemoBridgeMessage);
      channel.close();
      if (channelRef.current === channel) {
        channelRef.current = null;
      }
    };
  }, [router, isGuide]);

  return null;
}
