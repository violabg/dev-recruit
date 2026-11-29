import { describe, expect, it } from "vitest";
import {
  getWorkflow,
  pluginSkillMarkdown,
  renderWorkflow,
  WORKFLOW_NAMES,
  WORKFLOWS,
} from "@/lib/mcp/workflows";
import { ALL_TOOLS } from "@/lib/mcp/tools";

describe("workflow registry", () => {
  it("lists the workflows of the phase flow", () => {
    expect(WORKFLOW_NAMES).toEqual([
      "action-center",
      "create-position",
      "phase-preparation",
      "exercise-for-candidate",
      "schedule-session",
      "session-prep",
    ]);
  });

  it("names only tools the model can call and workflows that exist", () => {
    const callable = new Set(
      ALL_TOOLS.filter((tool) => !tool.appOnly).map((tool) => tool.name),
    );
    const names = new Set<string>(WORKFLOW_NAMES);
    for (const workflow of WORKFLOWS) {
      for (const [, token] of workflow.steps.matchAll(/`([a-z_-]+)`/g)) {
        // Values of tool arguments, not tool names
        if (["resume_gap"].includes(token)) continue;
        if (token.includes("_")) expect(callable, `${workflow.name}: ${token}`).toContain(token);
        else if (token.includes("-")) expect(names, `${workflow.name}: ${token}`).toContain(token);
      }
    }
  });

  it("uses the words of the phase flow, never the removed ones", () => {
    for (const workflow of WORKFLOWS) {
      const prose = [workflow.title, workflow.description, workflow.whenToUse, workflow.steps]
        .join("\n")
        .replace(/`[^`]*`/g, "");
      expect(prose, workflow.name).not.toMatch(/colloqui|\bkit\b|criteri|\bround\b|\bquiz\b|\btest\b|scorecard/i);
    }
  });

  it("has a unique name and non-empty steps per workflow", () => {
    for (const workflow of WORKFLOWS) {
      expect(workflow.title.length).toBeGreaterThan(0);
      expect(workflow.whenToUse.length).toBeGreaterThan(0);
      expect(workflow.steps.length).toBeGreaterThan(0);
    }
    expect(new Set(WORKFLOW_NAMES).size).toBe(WORKFLOW_NAMES.length);
  });

  it("finds a workflow by name", () => {
    expect(getWorkflow("action-center")).toBe(WORKFLOWS[0]);
  });
});

describe("renderWorkflow", () => {
  it("renders title, when and steps", () => {
    const text = renderWorkflow(WORKFLOWS[0]);
    expect(text.startsWith(`# ${WORKFLOWS[0].title}`)).toBe(true);
    expect(text).toContain(`Quando: ${WORKFLOWS[0].whenToUse}`);
    expect(text).toContain(WORKFLOWS[0].steps);
  });
});

describe("pluginSkillMarkdown", () => {
  it("writes the front matter and the get_workflow call", () => {
    const workflow = WORKFLOWS[1];
    const markdown = pluginSkillMarkdown(workflow);
    expect(markdown).toContain(`name: ${workflow.name}`);
    expect(markdown).toContain(`description: ${workflow.description}`);
    expect(markdown).toContain(
      `Chiama lo strumento \`get_workflow\` con \`name: "${workflow.name}"\``,
    );
  });
});
