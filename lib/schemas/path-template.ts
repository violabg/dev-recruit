import { z } from "zod";

// ====================
// PATH TEMPLATE SCHEMAS
// ====================

export const PHASE_TYPE_VALUES = ["screening", "technical", "final"] as const;

export const phaseTypeSchema = z.enum(PHASE_TYPE_VALUES, {
  error: "Tipo di fase non valido",
});

export const pathTemplateFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, { error: "Il nome deve avere almeno 2 caratteri" })
    .max(80, { error: "Il nome può avere al massimo 80 caratteri" }),
  description: z
    .string()
    .trim()
    .max(500, { error: "Massimo 500 caratteri" })
    .optional(),
  phases: z
    .array(
      z.object({
        name: z
          .string()
          .trim()
          .min(2, { error: "Il nome della fase deve avere almeno 2 caratteri" })
          .max(60, { error: "Massimo 60 caratteri" }),
        type: phaseTypeSchema,
      }),
    )
    .min(1, { error: "Aggiungi almeno una fase" })
    .max(10, { error: "Massimo 10 fasi" }),
});

// ====================
// TYPE EXPORTS
// ====================

export type PathTemplateFormData = z.infer<typeof pathTemplateFormSchema>;
