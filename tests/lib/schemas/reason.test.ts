import { reasonFormSchema } from "@/lib/schemas/reason";
import { describe, expect, it } from "vitest";

const valid = { label: "Fit/motivazione", order: 0, isActive: true };

function firstMessage(result: { success: boolean; error?: any }): string {
  return result.error.issues[0].message;
}

describe("reasonFormSchema", () => {
  it("accepts a valid reason", () => {
    expect(reasonFormSchema.safeParse(valid).success).toBe(true);
  });

  it("trims the label", () => {
    const result = reasonFormSchema.safeParse({ ...valid, label: "  Altro  " });

    expect(result.success).toBe(true);
    expect((result as any).data?.label).toBe("Altro");
  });

  it("refuses a label shorter than 2 characters", () => {
    const result = reasonFormSchema.safeParse({ ...valid, label: " a " });

    expect(result.success).toBe(false);
    expect(firstMessage(result as any)).toBe(
      "Il motivo deve avere almeno 2 caratteri",
    );
  });

  it("refuses a label longer than 80 characters", () => {
    const result = reasonFormSchema.safeParse({
      ...valid,
      label: "a".repeat(81),
    });

    expect(result.success).toBe(false);
    expect(firstMessage(result as any)).toBe(
      "Il motivo può avere al massimo 80 caratteri",
    );
  });

  it("refuses a negative order", () => {
    const result = reasonFormSchema.safeParse({ ...valid, order: -1 });

    expect(result.success).toBe(false);
    expect(firstMessage(result as any)).toBe("Ordine non valido");
  });

  it("refuses a non-integer order", () => {
    expect(
      reasonFormSchema.safeParse({ ...valid, order: 1.5 }).success,
    ).toBe(false);
    expect(reasonFormSchema.safeParse({ ...valid, order: "1" }).success).toBe(
      false,
    );
  });

  it("requires the active flag", () => {
    const { isActive: _isActive, ...withoutFlag } = valid;

    expect(reasonFormSchema.safeParse(withoutFlag).success).toBe(false);
  });
});
