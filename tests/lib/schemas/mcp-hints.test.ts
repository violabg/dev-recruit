import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  createPositionDraftInputSchema,
  phasePreparationDraftInputSchema,
  openExerciseFormInputSchema,
  exerciseDraftInputSchema,
} from "@/lib/schemas/mcp";
import { positionFormSchema } from "@/lib/schemas/position";
import { exerciseEditorSchema } from "@/lib/schemas/exercise";
import { mockOpenQuestion } from "@/tests/mocks";

type JsonSchema = {
  properties: Record<string, { description?: string; items?: JsonSchema }>;
};

const json = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }) as unknown as JsonSchema;

describe("MCP tool input hints", () => {
  it("carries the per-type question fields in the exercise draft schema", () => {
    const { properties } = json(exerciseDraftInputSchema);

    expect(properties.questions.description).toMatch(/multiple_choice: .*almeno 4/);
    expect(properties.questions.description).toMatch(/code_snippet: .*sampleSolution/);
    expect(properties.timeLimit.description).toMatch(/null senza limite/);
    expect(json(openExerciseFormInputSchema).properties.difficulty.description).toMatch(/1.*5/);
  });

  it("carries the position rules", () => {
    expect(
      json(createPositionDraftInputSchema).properties.description.description,
    ).toMatch(/discriminatori/);
  });

  it("carries the phase rules: exercise of a phase, shared preparation", () => {
    expect(json(exerciseDraftInputSchema).properties.positionPhaseId.description).toMatch(
      /al massimo uno/,
    );
    expect(json(phasePreparationDraftInputSchema).properties.items.description).toMatch(
      /mai da un candidato/,
    );
  });

  it("leaves the dashboard schemas without the assistant hints", () => {
    expect(json(exerciseEditorSchema).properties.questions.description).toBeUndefined();
    expect(
      json(positionFormSchema).properties.description.description ?? "",
    ).not.toMatch(/discriminatori/);
  });

  it("keeps the dashboard validation", () => {
    const result = exerciseDraftInputSchema.safeParse({
      positionPhaseId: "ph-1",
      title: "Test",
      timeLimit: null,
      questions: [mockOpenQuestion({})],
    });
    expect(result.success).toBe(true);

    const invalid = exerciseDraftInputSchema.safeParse({
      positionPhaseId: "ph-1",
      title: "a",
      timeLimit: null,
      questions: [mockOpenQuestion({})],
    });
    expect(invalid.success).toBe(false);
  });
});
