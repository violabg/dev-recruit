import { z } from "zod";

// ====================
// REASON SCHEMAS
// ====================

export const reasonFormSchema = z.object({
  label: z
    .string()
    .trim()
    .min(2, { error: "Il motivo deve avere almeno 2 caratteri" })
    .max(80, { error: "Il motivo può avere al massimo 80 caratteri" }),
  order: z.number().int().min(0, { error: "Ordine non valido" }),
  isActive: z.boolean(),
});

// ====================
// TYPE EXPORTS
// ====================

export type ReasonFormData = z.infer<typeof reasonFormSchema>;
