"use client";

import {
  createAgent,
  registerTools,
  type AgentAction,
} from "@ui-sdk/react/agent";
import { createHistory } from "@ui-sdk/react/history";
import { elementOf } from "@ui-sdk/core/observe";

export type UiSdkAgentInstance = ReturnType<typeof createAgent>;
export type UiSdkHistoryInstance = ReturnType<typeof createHistory>;

export type AgentApprovalHandler = (
  step: AgentAction,
  context: { signal: AbortSignal },
) => boolean | Promise<boolean>;

declare global {
  interface Window {
    __uiSdkAgent?: UiSdkAgentInstance;
    __uiSdkHistory?: UiSdkHistoryInstance;
  }
}

let agentInstance: UiSdkAgentInstance | null = null;
let historyInstance: UiSdkHistoryInstance | null = null;
let approvalHandler: AgentApprovalHandler | null = null;
let approvalPendingCount = 0;
const approvalListeners = new Set<(pending: boolean) => void>();

function setApprovalPendingDelta(delta: 1 | -1) {
  const prev = approvalPendingCount > 0;
  approvalPendingCount = Math.max(0, approvalPendingCount + delta);
  const next = approvalPendingCount > 0;
  if (prev !== next) {
    for (const listener of approvalListeners) {
      listener(next);
    }
  }
}

export function subscribeAgentApprovalPending(
  listener: (pending: boolean) => void,
): () => void {
  approvalListeners.add(listener);
  if (approvalPendingCount > 0) {
    listener(true);
  }
  return () => {
    approvalListeners.delete(listener);
  };
}

/**
 * Registers an in-app approval UI (e.g. an AlertDialog) for steps marked with
 * `data-agent-confirm`. Returns a cleanup function that unregisters it.
 */
export function setAgentApprovalHandler(
  handler: AgentApprovalHandler | null,
): () => void {
  approvalHandler = handler;
  return () => {
    if (approvalHandler === handler) {
      approvalHandler = null;
    }
  };
}

function allowAgentStep(
  step: AgentAction,
  context: { signal: AbortSignal },
): boolean | Promise<boolean> {
  if (!step.confirm) {
    return true;
  }
  if (approvalHandler) {
    setApprovalPendingDelta(1);
    try {
      const decision = approvalHandler(step, context);
      if (decision && typeof (decision as Promise<boolean>).finally === "function") {
        return (decision as Promise<boolean>).finally(() => {
          setApprovalPendingDelta(-1);
        });
      }
      setApprovalPendingDelta(-1);
      return decision;
    } catch (error) {
      setApprovalPendingDelta(-1);
      throw error;
    }
  }
  return typeof window !== "undefined" && typeof window.confirm === "function"
    ? window.confirm(step.confirm)
    : false;
}

/**
 * Returns the singleton UI SDK agent bridge on the client.
 * Exposes `snapshot()`, `query()`, `act()`, and `subscribe()` for mounted UI SDK components.
 */
export function getUiSdkAgent(): UiSdkAgentInstance | null {
  if (typeof window === "undefined") return null;
  if (!agentInstance) {
    agentInstance = createAgent({ allow: allowAgentStep });
    if (process.env.NODE_ENV === "development") {
      window.__uiSdkAgent = agentInstance;
    }
  }
  return agentInstance;
}

/**
 * Returns the singleton UI SDK history recorder attached to the agent bridge.
 * Supports `undoSource("agent")` to revert only agent-made changes while
 * preserving manual user edits.
 */
export function getUiSdkHistory(): UiSdkHistoryInstance | null {
  if (typeof window === "undefined") return null;
  const agent = getUiSdkAgent();
  if (!agent) return null;
  if (!historyInstance) {
    historyInstance = createHistory(agent);
    if (process.env.NODE_ENV === "development") {
      window.__uiSdkHistory = historyInstance;
    }
  }
  return historyInstance;
}

/**
 * Registers UI SDK's `snapshot`, `query`, and `act` tools with the browser's
 * WebMCP (`document.modelContext`) when supported.
 */
export function registerUiSdkWebMcpTools(): () => void {
  const agent = getUiSdkAgent();
  if (!agent) return () => {};
  // Bridge's own allow handler already prompts for data-agent-confirm steps.
  return registerTools(agent, { allow: () => true });
}

/**
 * Highlights mounted controls by their UI SDK ref (using `elementOf`) so the
 * recruiter can immediately see which fields the agent modified or staged.
 */
export function highlightAgentRefs(
  refs: readonly string[],
  durationMs = 2400,
): () => void {
  if (typeof window === "undefined" || refs.length === 0) return () => {};

  const elements: HTMLElement[] = [];
  for (const ref of refs) {
    try {
      const el = elementOf(ref);
      if (el) {
        el.setAttribute("data-agent-highlighted", "");
        elements.push(el);
      }
    } catch {
      // Ignore refs that are no longer mounted.
    }
  }

  const cleanup = () => {
    for (const el of elements) {
      el.removeAttribute("data-agent-highlighted");
    }
  };

  if (durationMs <= 0) return cleanup;
  const timer = window.setTimeout(cleanup, durationMs);
  return () => {
    window.clearTimeout(timer);
    cleanup();
  };
}
