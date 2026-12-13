/**
 * Client-safe registry of assistant tool names that execute on the server
 * (so `UiCopilotSheet`'s `onToolCall` leaves them to `/api/assistant`).
 */

export const ASSISTANT_DB_READ_TOOL_NAMES = [
  "action_center",
  "list_positions",
  "get_position",
  "get_application",
  "list_sessions",
  "get_session",
  "search_candidates",
  "list_users",
  "list_path_templates",
  "list_reference_data",
] as const;

export const ASSISTANT_PLAN_TOOL_NAME = "propose_plan" as const;

export const ASSISTANT_SERVER_TOOL_NAMES: ReadonlySet<string> = new Set([
  ...ASSISTANT_DB_READ_TOOL_NAMES,
  ASSISTANT_PLAN_TOOL_NAME,
]);
