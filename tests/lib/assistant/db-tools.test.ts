import { describe, expect, it } from "vitest";

import {
  compactReadToolResult,
  DB_READ_TOOL_NAMES,
  toDashboardPath,
} from "@/lib/assistant/db-tools";
import type { McpToolResult } from "@/lib/mcp/tools/types";

describe("assistant DB read-tool adapter", () => {
  it("converts full dashboard URLs to relative paths and rejects external URLs", () => {
    expect(
      toDashboardPath("http://localhost:3000/dashboard/positions/pos-1?tab=percorso"),
    ).toBe("/dashboard/positions/pos-1?tab=percorso");
    expect(toDashboardPath("/dashboard/sessions/s-1/feedback")).toBe(
      "/dashboard/sessions/s-1/feedback",
    );
    expect(toDashboardPath("https://example.com/admin")).toBeUndefined();
    expect(toDashboardPath("not-a-url")).toBeUndefined();
  });

  it("compacts action_center queues into non-empty items with dashboard paths", () => {
    const raw: McpToolResult = {
      text: "Hai 2 attività in sospeso.",
      auditSummary: "test",
      structured: {
        actor: "owner",
        widget: {
          kind: "action-center",
          title: "Le mie azioni",
          actorLabel: "Responsabile",
          url: "http://localhost:3000/dashboard",
          queues: [
            {
              key: "triage",
              title: "CV da valutare",
              short: "Triage",
              empty: "Nessuno",
              rows: [],
            },
            {
              key: "finalDecision",
              title: "Decisioni finali",
              short: "Decisioni",
              empty: "Nessuna",
              rows: [
                {
                  title: "Mario Rossi",
                  meta: "Senior Frontend",
                  url: "http://localhost:3000/dashboard/applications/app-1/decision",
                },
              ],
            },
          ],
        },
      },
    };

    const compacted = compactReadToolResult("action_center", raw);
    expect(compacted.actor).toBe("owner");
    expect(compacted.queues).toEqual([
      {
        title: "Decisioni finali",
        count: 1,
        items: [
          {
            title: "Mario Rossi",
            meta: "Senior Frontend",
            path: "/dashboard/applications/app-1/decision",
          },
        ],
      },
    ]);
  });

  it("strips MCP widget chrome and normalizes urls for list/detail tools", () => {
    const raw: McpToolResult = {
      text: "Senior React (open)",
      auditSummary: "test",
      structured: {
        widget: { kind: "position", huge: true },
        positions: [
          {
            id: "pos-1",
            title: "Senior React",
            status: "open",
            url: "http://localhost:3000/dashboard/positions/pos-1",
            description: "x".repeat(700),
          },
        ],
      },
    };

    const compacted = compactReadToolResult("list_positions", raw);
    const data = compacted.data as {
      widget?: unknown;
      positions: Array<{ id: string; path: string; description: string }>;
    };
    expect(data.widget).toBeUndefined();
    expect(data.positions[0]?.path).toBe("/dashboard/positions/pos-1");
    expect(data.positions[0]?.description.length).toBeLessThanOrEqual(500);
  });

  it("exposes the expected read-only DB tool names", () => {
    expect(Array.from(DB_READ_TOOL_NAMES).sort()).toEqual([
      "action_center",
      "get_application",
      "get_position",
      "get_session",
      "list_positions",
      "list_sessions",
    ]);
  });
});
