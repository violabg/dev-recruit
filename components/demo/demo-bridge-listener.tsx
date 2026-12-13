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
  highlightDemoTarget,
} from "@/lib/demo/highlight";

/**
 * Listens for navigation and refresh commands sent by the /demo companion
 * window in POC mode so the presenter can drive the existing app tab without
 * spawning extra tabs.
 */
export function DemoBridgeListener() {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const isGuide = pathname === "/demo";
  const pathnameRef = useRef(pathname);
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    pathnameRef.current = pathname;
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
        channel.postMessage({
          type: "highlight-result",
          label: msg.label,
          found: highlightDemoTarget(msg.label),
        } satisfies DemoBridgeMessage);
        return;
      }

      if (msg.type === "clear-highlight") {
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
            pathnameRef.current.startsWith("/dashboard/candidates/"))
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
    window.addEventListener("pagehide", onPageHide);
    channel.postMessage({
      type: "location",
      pathname: pathnameRef.current,
      search: window.location.search,
    } satisfies DemoBridgeMessage);

    return () => {
      clearDemoHighlight();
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
