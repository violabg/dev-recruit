import { z } from "zod";
import { reasonNoteSchema } from "./application";
import { baseSchemas } from "./base";

// ====================
// APPLICATION PHASE SCHEMAS
// ====================
// Progress of an application through the phases of its position's path.

export const APPLICATION_PHASE_STATUS_VALUES = [
  "pending",
  "session_planned",
  "awaiting_decision",
  "advanced",
  "stopped",
] as const;
export type ApplicationPhaseStatus =
  (typeof APPLICATION_PHASE_STATUS_VALUES)[number];

export const PHASE_OUTCOME_VALUES = ["advance", "stop"] as const;
export type PhaseOutcome = (typeof PHASE_OUTCOME_VALUES)[number];

export const advanceApplicationPhaseSchema = z.object({
  applicationPhaseId: baseSchemas.id,
});

export type AdvanceApplicationPhaseInput = z.infer<
  typeof advanceApplicationPhaseSchema
>;

export const stopApplicationSchema = z
  .object({ applicationId: baseSchemas.id })
  .extend(reasonNoteSchema.shape);

export type StopApplicationInput = z.infer<typeof stopApplicationSchema>;
