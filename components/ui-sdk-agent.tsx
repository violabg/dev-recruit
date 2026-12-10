"use client";

import { getUiSdkAgent, registerUiSdkWebMcpTools } from "@/lib/ui-sdk-agent";
import { useEffect } from "react";

// Initialize the bridge eagerly on the client so it captures components as
// soon as they mount.
getUiSdkAgent();

/**
 * Connects the UI SDK agent bridge and registers WebMCP browser tools
 * (`document.modelContext`) when the browser supports them.
 */
export function UiSdkAgent() {
  useEffect(() => {
    return registerUiSdkWebMcpTools();
  }, []);

  return null;
}
