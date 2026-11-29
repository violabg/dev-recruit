import { pathTemplateFormSchema } from "@/lib/schemas/path-template";
import { describe, expect, it } from "vitest";

const valid = {
  name: "Standard dev",
  description: "Percorso base",
  phases: [
    { name: "Conoscitivo", type: "screening" },
    { name: "Tecnico", type: "technical" },
    { name: "Finale", type: "final" },
  ],
};

function firstMessage(result: { success: boolean; error?: any }): string {
  return result.error.issues[0].message;
}

describe("pathTemplateFormSchema", () => {
  it("accepts a valid template", () => {
    const result = pathTemplateFormSchema.safeParse(valid);

    expect(result.success).toBe(true);
    expect((result as any).data?.phases).toHaveLength(3);
  });

  it("accepts a template without description", () => {
    const { description: _description, ...withoutDescription } = valid;

    expect(pathTemplateFormSchema.safeParse(withoutDescription).success).toBe(
      true,
    );
  });

  it("refuses a name shorter than 2 characters", () => {
    const result = pathTemplateFormSchema.safeParse({ ...valid, name: "a" });

    expect(result.success).toBe(false);
    expect(firstMessage(result as any)).toBe(
      "Il nome deve avere almeno 2 caratteri",
    );
  });

  it("refuses a name longer than 80 characters", () => {
    const result = pathTemplateFormSchema.safeParse({
      ...valid,
      name: "a".repeat(81),
    });

    expect(result.success).toBe(false);
    expect(firstMessage(result as any)).toBe(
      "Il nome può avere al massimo 80 caratteri",
    );
  });

  it("refuses a description longer than 500 characters", () => {
    const result = pathTemplateFormSchema.safeParse({
      ...valid,
      description: "a".repeat(501),
    });

    expect(result.success).toBe(false);
    expect(firstMessage(result as any)).toBe("Massimo 500 caratteri");
  });

  it("refuses a template without phases", () => {
    const result = pathTemplateFormSchema.safeParse({ ...valid, phases: [] });

    expect(result.success).toBe(false);
    expect(firstMessage(result as any)).toBe("Aggiungi almeno una fase");
  });

  it("refuses more than 10 phases", () => {
    const result = pathTemplateFormSchema.safeParse({
      ...valid,
      phases: Array.from({ length: 11 }, () => ({
        name: "Fase",
        type: "screening",
      })),
    });

    expect(result.success).toBe(false);
    expect(firstMessage(result as any)).toBe("Massimo 10 fasi");
  });

  it("refuses an unknown phase type", () => {
    const result = pathTemplateFormSchema.safeParse({
      ...valid,
      phases: [{ name: "Fase", type: "discovery" }],
    });

    expect(result.success).toBe(false);
    expect(firstMessage(result as any)).toBe("Tipo di fase non valido");
  });

  it("refuses a phase name shorter than 2 characters", () => {
    const result = pathTemplateFormSchema.safeParse({
      ...valid,
      phases: [{ name: "a", type: "screening" }],
    });

    expect(result.success).toBe(false);
    expect(firstMessage(result as any)).toBe(
      "Il nome della fase deve avere almeno 2 caratteri",
    );
  });

  it("refuses a phase name longer than 60 characters", () => {
    const result = pathTemplateFormSchema.safeParse({
      ...valid,
      phases: [{ name: "a".repeat(61), type: "screening" }],
    });

    expect(result.success).toBe(false);
    expect(firstMessage(result as any)).toBe("Massimo 60 caratteri");
  });
});
