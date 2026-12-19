/**
 * Client-safe registry of assistant tool names that execute on the server
 * (so `UiCopilotSheet`'s `onToolCall` leaves them to `/api/assistant`).
 */

export const ASSISTANT_DB_READ_TOOL_NAMES = [
  "action_center",
  "list_positions",
  "get_position",
  "get_phase_preparation",
  "list_applications",
  "get_application",
  "list_sessions",
  "get_session",
  "get_session_feedback",
  "search_candidates",
  "get_candidate",
  "list_exercises",
  "get_exercise",
  "list_presets",
  "list_reasons",
  "list_users",
  "list_path_templates",
  "list_reference_data",
] as const;

export const ASSISTANT_PLAN_TOOL_NAME = "propose_plan" as const;

export const ASSISTANT_SERVER_TOOL_NAMES: ReadonlySet<string> = new Set([
  ...ASSISTANT_DB_READ_TOOL_NAMES,
  ASSISTANT_PLAN_TOOL_NAME,
]);
