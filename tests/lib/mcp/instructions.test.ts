import { describe, expect, it } from "vitest";
import { MCP_SERVER_INSTRUCTIONS } from "@/lib/mcp/instructions";

describe("MCP server instructions", () => {
  it("speak the vocabulary of the phase flow", () => {
    for (const word of ["Preparazione della fase", "Sessione", "Riscontri", "attore"]) {
      expect(MCP_SERVER_INSTRUCTIONS).toContain(word);
    }
    expect(MCP_SERVER_INSTRUCTIONS).not.toMatch(/colloqui|\bkit\b|criteri|\bround\b|test inviat/i);
  });

  it("name the form tools of the widgets", () => {
    for (const tool of ["open_position_form", "open_exercise_form", "open_schedule_form", "get_workflow"]) {
      expect(MCP_SERVER_INSTRUCTIONS).toContain(tool);
    }
  });
});
