"use client";

import { subscribeAgentApprovalPending } from "@/lib/ui-sdk-agent";
import { bindPersistentLayer } from "@ui-sdk/core";
import { useEffect, useRef } from "react";

/**
 * Keeps the assistant in the browser top layer above modal dialogs without
 * making it inert, while yielding to blocking agent approval AlertDialogs.
 */
export function AssistantOverlayLayer({
  children,
}: {
  children: React.ReactNode;
}) {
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
