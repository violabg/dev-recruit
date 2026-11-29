import type { z } from "zod";
import type { McpActor } from "../auth";
import type { McpScope, McpToolGroup } from "../config";

export type WidgetId =
  | "action-center"
  | "position"
  | "application-flow"
  | "draft-preview"
  | "position-form"
  | "exercise-form"
  | "schedule-form";

/** A cache refresh the MCP wrapper applies with the route-handler helpers */
export type InvalidationRequest =
  | { kind: "position"; positionId: string }
  | { kind: "exercise"; exerciseId?: string; positionId: string }
  | {
      kind: "candidate";
      candidateId: string;
      positionId: string;
      applicationId: string;
    }
  | { kind: "phase_preparation"; positionId: string; positionPhaseId: string }
  | {
      kind: "application_phase";
      applicationId: string;
      candidateId: string;
      positionId: string;
      applicationPhaseId: string;
    }
  | {
      kind: "session";
      sessionId: string;
      applicationPhaseId: string;
      applicationId: string;
      candidateId: string;
      positionId: string;
    };

export interface McpToolResult {
  /** Italian plain text, usable without any widget */
  text: string;
  structured?: Record<string, unknown>;
  links?: { label: string; url: string }[];
  invalidate?: InvalidationRequest[];
  /** Ids, counts or codes for the audit log; never candidate text */
  auditSummary: string;
}

export interface McpToolDefinition<S extends z.ZodTypeAny = z.ZodTypeAny> {
  name: string;
  title: string;
  description: string;
  /** Exactly one scope; no scope implies another */
  scope: McpScope;
  group: McpToolGroup;
  inputSchema: S;
  widget?: WidgetId;
  /**
   * Callable only from a widget (MCP Apps visibility "app"), never by the
   * model: the confirmations a person gives with a button.
   */
  appOnly?: boolean;
  readOnly: boolean;
  handler(actor: McpActor, input: z.infer<S>): Promise<McpToolResult>;
}

export function defineTool<S extends z.ZodTypeAny>(
  def: McpToolDefinition<S>,
): McpToolDefinition<S> {
  return def;
}
