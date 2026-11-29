import { describe, expect, it } from "vitest";
import { exerciseFormWidget } from "@/lib/mcp/widgets/exercise-form";
import { chosenQuestionTypes, exerciseRequest } from "@/lib/mcp/widgets/exercise-request";

const position = { id: "pos-1", title: "Frontend", experienceLevel: "Senior", skills: ["React", "CSS"] };
const phase = { id: "ph-1", name: "Tecnico", type: "Tecnico" };

describe("exerciseFormWidget", () => {
  it("starts from the dashboard defaults of the position", () => {
    const widget = exerciseFormWidget(position, phase, { positionPhaseId: "ph-1" });

    expect(widget.prefill).toEqual({
      exerciseTitle: "Esercizio per Frontend (Senior)",
      instructions: "",
      questionCount: 10,
      difficulty: 3,
      includeMultipleChoice: true,
      includeOpenQuestions: true,
      includeCodeSnippets: true,
      includeBehavioralScenarios: false,
      enableTimeLimit: true,
      timeLimit: 30,
    });
    expect(widget.previewTool).toBe("save_exercise_draft");
    expect(widget.phase).toEqual(phase);
    expect(widget.url).toContain("/dashboard/positions/pos-1/phases/ph-1");
  });

  it("applies what the assistant knows; null time limit turns the limit off", () => {
    const widget = exerciseFormWidget(position, phase, {
      positionPhaseId: "ph-1",
      exerciseTitle: "  Exercise CSS ",
      instructions: " solo layout ",
      difficulty: 5,
      includeCodeSnippets: false,
      timeLimit: null,
    });

    expect(widget.prefill).toMatchObject({
      exerciseTitle: "Exercise CSS",
      instructions: "solo layout",
      difficulty: 5,
      includeCodeSnippets: false,
      enableTimeLimit: false,
      timeLimit: 30,
    });
  });
});

describe("exerciseRequest", () => {
  const values = exerciseFormWidget(position, phase, { positionPhaseId: "ph-1" }).prefill;

  it("lists the chosen parameters and the preview tool", () => {
    const text = exerciseRequest(position, phase, { ...values, instructions: "hook" }, "save_exercise_draft");

    expect(text).toContain("positionPhaseId ph-1");
    expect(text).toContain("checklist della fase (get_phase_preparation)");
    expect(text).not.toContain("criteri");
    expect(text).toContain("10 domande, difficoltà 3/5 (media)");
    expect(text).toContain("code_snippet");
    expect(text).not.toContain("behavioral_scenario");
    expect(text).toContain("limite di tempo: 30 minuti");
    expect(text).toContain("istruzioni: hook");
    expect(text).toContain("(React, CSS)");
    expect(text).toContain("save_exercise_draft (timeLimit 30)");
  });

  it("asks for no time limit and leaves out empty instructions", () => {
    const text = exerciseRequest(position, phase, { ...values, enableTimeLimit: false }, "save_exercise_draft");

    expect(text).toContain("nessun limite di tempo");
    expect(text).toContain("(timeLimit null)");
    expect(text).not.toContain("istruzioni:");
  });

  it("knows when no question type is chosen", () => {
    expect(
      chosenQuestionTypes({
        ...values,
        includeMultipleChoice: false,
        includeOpenQuestions: false,
        includeCodeSnippets: false,
      }),
    ).toEqual([]);
  });
});
