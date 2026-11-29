import { describe, expect, it } from "vitest";
import {
  getWorkflow,
  pluginSkillMarkdown,
  renderWorkflow,
  WORKFLOW_NAMES,
  WORKFLOWS,
} from "@/lib/mcp/workflows";

describe("workflow registry", () => {
  it("lists the three workflows of the reduced surface", () => {
    expect(WORKFLOW_NAMES).toEqual([
      "action-center",
      "create-position",
      "quiz-for-candidate",
    ]);
    expect(WORKFLOWS).toHaveLength(3);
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
