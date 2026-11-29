import { z } from "zod";

// ====================
// PHASE PREPARATION SCHEMAS
// ====================
// The preparation of one phase: checklist items, questions and predefined
// interviewers. The phase's exercise is saved by saveExercise, never here.

export const phasePreparationItemSchema = z.object({
  kind: z.enum(["checklist", "question"]),
  text: z
    .string()
    .trim()
    .min(3, "Ogni voce deve avere almeno 3 caratteri")
    .max(500),
  origin: z.enum(["manual", "position"]),
});

export const phasePreparationFormSchema = z.object({
  positionPhaseId: z.string().min(1),
  version: z.number().int().min(0),
  items: z.array(phasePreparationItemSchema).max(100),
  interviewerIds: z.array(z.string().min(1)).max(10),
});

// AI output of the phase preparation generation: a proposal only. Plain
// shapes, so the strict output mode accepts it.
export const phasePreparationProposalSchema = z.object({
  items: z
    .array(
      z.object({
        kind: z.enum(["checklist", "question"]),
        text: z.string().min(3).max(500),
      }),
    )
    .min(1)
    .max(100),
});

// ====================
// TYPE EXPORTS
// ====================

export type PhasePreparationFormData = z.infer<
  typeof phasePreparationFormSchema
>;
export type PhasePreparationProposal = z.infer<
  typeof phasePreparationProposalSchema
>;
