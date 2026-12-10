import type { CurrentUser } from "@/lib/auth-server";
import type { McpActor } from "@/lib/mcp/auth";
import {
  actionCenterTool,
  getApplicationTool,
  getPositionTool,
  getSessionTool,
  listPositionsTool,
  listSessionsTool,
} from "@/lib/mcp/tools/read";
import type { McpToolDefinition, McpToolResult } from "@/lib/mcp/tools/types";
import type { ActionCenterWidget } from "@/lib/mcp/widgets/types";
import { toActor } from "@/lib/services/actor";
import { UserError } from "@/lib/services/user-error";
import { tool } from "ai";

const ASSISTANT_READ_TOOLS = [
  actionCenterTool,
  listPositionsTool,
  getPositionTool,
  getApplicationTool,
  listSessionsTool,
  getSessionTool,
] as const;

export const DB_READ_TOOL_NAMES = new Set<string>(
  ASSISTANT_READ_TOOLS.map((def) => def.name),
);

const MAX_ROWS_PER_QUEUE = 6;
const MAX_LIST_ITEMS = 12;
const MAX_TEXT_LENGTH = 800;

/**
 * Converts an absolute app URL (`http://.../dashboard/...`) to a relative
 * `/dashboard/...` path suitable for the client `navigate` tool.
 */
export function toDashboardPath(url: string | undefined): string | undefined {
  if (!url) return undefined;
  if (url.startsWith("/dashboard")) return url;
  try {
    const parsed = new URL(url);
    if (parsed.pathname.startsWith("/dashboard")) {
      return `${parsed.pathname}${parsed.search}`;
    }
  } catch {
    // Ignore malformed URLs
  }
  return undefined;
}

function truncateText(value: string | null | undefined, max = MAX_TEXT_LENGTH) {
  if (!value) return value;
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function normalizePaths(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.slice(0, MAX_LIST_ITEMS).map(normalizePaths);
  }
  if (value && typeof value === "object") {
    if (value instanceof Date) return value.toISOString();
    const record = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(record)) {
      if (k === "widget") continue;
      if (k === "url" && typeof v === "string") {
        const path = toDashboardPath(v);
        if (path) out.path = path;
        continue;
      }
      if (k === "description" && typeof v === "string") {
        out[k] = truncateText(v, 500);
        continue;
      }
      if (k === "cvText" && typeof v === "string") {
        out[k] = truncateText(v, 1000);
        continue;
      }
      out[k] = normalizePaths(v);
    }
    return out;
  }
  return value;
}

/**
 * Compacts an MCP read-tool result for the in-app Copilot: drops bulky MCP Apps
 * widget chrome, converts deep links into `/dashboard/...` paths for `navigate`,
 * and bounds list lengths so responses stay well within Groq's 8K TPM budget.
 */
export function compactReadToolResult(
  toolName: string,
  result: McpToolResult,
): Record<string, unknown> {
  if (toolName === "action_center") {
    const widget = result.structured?.widget as ActionCenterWidget | undefined;
    const queues = (widget?.queues ?? [])
      .filter((queue) => queue.rows.length > 0)
      .map((queue) => ({
        title: queue.title,
        count: queue.rows.length,
        items: queue.rows.slice(0, MAX_ROWS_PER_QUEUE).map((row) => ({
          title: row.title,
          meta: row.meta,
          path: toDashboardPath(row.url),
        })),
      }));

    return {
      actor: result.structured?.actor,
      summary: truncateText(result.text),
      queues,
    };
  }

  return {
    summary: truncateText(result.text),
    data: result.structured ? normalizePaths(result.structured) : undefined,
  };
}

function toAssistantActor(user: CurrentUser): McpActor {
  return {
    ...toActor(user),
    actorType: user.actor,
    clientId: "ui-assistant",
    scopes: ["recruit:read"],
    tokenId: "session",
  };
}

function wrapReadTool(
  def: McpToolDefinition<any>,
  actor: McpActor,
) {
  return tool({
    description: def.description,
    inputSchema: def.inputSchema,
    execute: async (input) => {
      try {
        const result = await def.handler(actor, input);
        return compactReadToolResult(def.name, result);
      } catch (error) {
        if (error instanceof UserError) {
          return { error: error.message };
        }
        return {
          error:
            error instanceof Error
              ? error.message
              : "Impossibile leggere i dati richiesti.",
        };
      }
    },
  });
}

/**
 * Builds the read-only database tools for `/api/assistant`, executed server-side
 * under the logged-in user's exact actor and independence rules.
 */
export function buildAssistantDbTools(user: CurrentUser) {
  const actor = toAssistantActor(user);
  return {
    action_center: wrapReadTool(actionCenterTool, actor),
    list_positions: wrapReadTool(listPositionsTool, actor),
    get_position: wrapReadTool(getPositionTool, actor),
    get_application: wrapReadTool(getApplicationTool, actor),
    list_sessions: wrapReadTool(listSessionsTool, actor),
    get_session: wrapReadTool(getSessionTool, actor),
  };
}
