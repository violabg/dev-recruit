"use client";

import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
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
  const router = useRouter();
  const pathnameRef = useRef(pathname);
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    pathnameRef.current = pathname;
    if (pathname === "/demo") return;
    channelRef.current?.postMessage({
      type: "location",
      pathname,
    } satisfies DemoBridgeMessage);
  }, [pathname]);

  useEffect(() => {
    if (pathnameRef.current === "/demo") return;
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
            pathnameRef.current.startsWith("/dashboard/sessions/"))
        ) {
          window.location.assign(msg.fallbackHref);
        } else {
          window.location.reload();
        }
      }
    };

    channel.addEventListener("message", onMessage);
    channel.postMessage({
      type: "location",
      pathname: pathnameRef.current,
    } satisfies DemoBridgeMessage);

    return () => {
      clearDemoHighlight();
      channel.removeEventListener("message", onMessage);
      channel.close();
      if (channelRef.current === channel) {
        channelRef.current = null;
      }
    };
  }, [router]);

  return null;
}
