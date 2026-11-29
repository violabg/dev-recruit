import { z } from "zod";

// ====================
// POSITION PHASE SCHEMAS
// ====================
// A phase of a position's path: a name and a type, nothing else.

export const positionPhaseFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Il nome della fase deve avere almeno 2 caratteri")
    .max(80),
  type: z.enum(["screening", "technical", "final"], {
    message: "Scegli il tipo di fase",
  }),
});

// ====================
// TYPE EXPORTS
// ====================

export type PositionPhaseFormData = z.infer<typeof positionPhaseFormSchema>;
