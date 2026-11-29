import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  createPositionDraftInputSchema,
  phasePreparationDraftInputSchema,
  openQuizFormInputSchema,
  quizDraftInputSchema,
} from "@/lib/schemas/mcp";
import { positionFormSchema } from "@/lib/schemas/position";
import { quizEditorSchema } from "@/lib/schemas/quiz";
import { mockOpenQuestion } from "@/tests/mocks";

type JsonSchema = {
  properties: Record<string, { description?: string; items?: JsonSchema }>;
};

const json = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }) as unknown as JsonSchema;

describe("MCP tool input hints", () => {
  it("carries the per-type question fields in the quiz draft schema", () => {
    const { properties } = json(quizDraftInputSchema);

    expect(properties.questions.description).toMatch(/multiple_choice: .*almeno 4/);
    expect(properties.questions.description).toMatch(/code_snippet: .*sampleSolution/);
    expect(properties.timeLimit.description).toMatch(/null senza limite/);
    expect(json(openQuizFormInputSchema).properties.difficulty.description).toMatch(/1.*5/);
  });

  it("carries the position rules", () => {
    expect(
      json(createPositionDraftInputSchema).properties.description.description,
    ).toMatch(/discriminatori/);
  });

  it("carries the phase rules: test of a phase, shared preparation", () => {
    expect(json(quizDraftInputSchema).properties.positionPhaseId.description).toMatch(
      /al massimo uno/,
    );
    expect(json(phasePreparationDraftInputSchema).properties.items.description).toMatch(
      /mai da un candidato/,
    );
  });

  it("leaves the dashboard schemas without the assistant hints", () => {
    expect(json(quizEditorSchema).properties.questions.description).toBeUndefined();
    expect(
      json(positionFormSchema).properties.description.description ?? "",
    ).not.toMatch(/discriminatori/);
  });

  it("keeps the dashboard validation", () => {
    const result = quizDraftInputSchema.safeParse({
      positionPhaseId: "ph-1",
      title: "Test",
      timeLimit: null,
      questions: [mockOpenQuestion({})],
    });
    expect(result.success).toBe(true);

    const invalid = quizDraftInputSchema.safeParse({
      positionPhaseId: "ph-1",
      title: "a",
      timeLimit: null,
      questions: [mockOpenQuestion({})],
    });
    expect(invalid.success).toBe(false);
  });
});
