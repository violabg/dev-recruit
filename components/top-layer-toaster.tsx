"use client";

import { bindPersistentLayer } from "@ui-sdk/core";
import * as React from "react";
import { Toaster, type ToasterProps } from "sonner";

/**
 * Keeps sonner's Toaster in the browser's top layer and bound as a persistent
 * UI SDK layer so toasts stay visible and interactive above open UI SDK modals.
 */
export function TopLayerToaster(props: ToasterProps) {
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const wrapper = ref.current;
    if (!wrapper) return;

    if (typeof wrapper.showPopover === "function") {
      try {
        wrapper.showPopover();
      } catch {
        // Ignore if popover is already open or unsupported in test environments.
      }
    }

    const release = bindPersistentLayer(wrapper);
    return () => {
      release();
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
    <div ref={ref} popover="manual" className="above-modals">
      <Toaster {...props} />
    </div>
  );
}
