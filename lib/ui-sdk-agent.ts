"use client";

import { createAgent, registerTools, type AgentAction } from "@ui-sdk/react/agent";

type UiSdkAgent = ReturnType<typeof createAgent>;

let agentInstance: UiSdkAgent | null = null;

function allowAgentStep(step: AgentAction): boolean {
  if (step.confirm) {
    return typeof window !== "undefined" && window.confirm(step.confirm);
  }
  return true;
}

/**
 * Returns the singleton UI SDK agent bridge on the client.
 * Exposes `snapshot()`, `query()`, and `act()` for mounted UI SDK components.
 */
export function getUiSdkAgent(): UiSdkAgent | null {
  if (typeof window === "undefined") return null;
  if (!agentInstance) {
    agentInstance = createAgent({ allow: allowAgentStep });
  }
  return agentInstance;
}

/**
 * Registers UI SDK's `snapshot`, `query`, and `act` tools with the browser's
 * WebMCP (`document.modelContext`) when supported.
 */
export function registerUiSdkWebMcpTools(): () => void {
  const agent = getUiSdkAgent();
  if (!agent) return () => {};
  return registerTools(agent, { allow: allowAgentStep });
}
