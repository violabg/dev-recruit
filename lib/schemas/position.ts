import { z } from "zod";
import { baseSchemas } from "./base";

// ====================
// POSITION SCHEMAS
// ====================

// Creation input: title, description, engagement type, optional path model
// (omitted or empty creates an empty path to build from scratch), optional
// responsible (set by the service from the actor when absent), and optional
// details (level, contract, skills) that also feed the AI description draft.
export const positionCreateSchema = z.object({
  title: z.string().trim().min(2, "Il titolo deve avere almeno 2 caratteri"),
  description: baseSchemas.description,
  engagementType: z.enum(["internal", "external"]),
  pathTemplateId: z
    .string()
    .trim()
    .transform((value) => (value ? value : undefined))
    .optional(),
  ownerId: z.string().min(1).optional(),
  experienceLevel: z.string().trim().max(100).optional(),
  skills: z.array(z.string().trim().min(1)).max(30).optional(),
  softSkills: z.array(z.string().trim().min(1)).max(30).optional(),
  contractType: z.string().trim().max(100).optional(),
});

// Edit input: the extended fields are optional and feed the AI description
// draft when filled.
export const positionEditSchema = z.object({
  title: z.string().trim().min(2, "Il titolo deve avere almeno 2 caratteri"),
  description: baseSchemas.description,
  ownerId: z.string().min(1, "Scegli un responsabile"),
  engagementType: z.enum(["internal", "external"]).optional(),
  experienceLevel: z.string().trim().max(100).optional(),
  skills: z.array(z.string().trim().min(1)).max(30).optional(),
  softSkills: z.array(z.string().trim().min(1)).max(30).optional(),
  contractType: z.string().trim().max(100).optional(),
});

// Generation of a position description: every detail is optional, so the
// description can be written (or improved) before the position is complete.
export const positionDescriptionSchema = z.object({
  title: z
    .string()
    .trim()
    .max(200, "Il titolo non può superare 200 caratteri")
    .optional(),
  experienceLevel: z.string().optional(),
  skills: z.array(z.string()).optional(),
  softSkills: z.array(z.string()).optional(),
  contractType: z.string().optional(),
  currentDescription: baseSchemas.description,
});

// ====================
// POSITION STATUS SCHEMAS
// ====================
// The status is not a form field: it changes through its own action.

export const POSITION_STATUS_VALUES = ["draft", "open", "closed"] as const;

export const positionStatusSchema = z.enum(POSITION_STATUS_VALUES, {
  error: () => "Stato della posizione non valido",
});

export type PositionStatus = z.infer<typeof positionStatusSchema>;

export const updatePositionStatusSchema = z.object({
  positionId: baseSchemas.id,
  status: positionStatusSchema,
});

export type UpdatePositionStatusInput = z.infer<
  typeof updatePositionStatusSchema
>;

// ====================
// TYPE EXPORTS
// ====================

export type PositionCreateData = z.infer<typeof positionCreateSchema>;
export type PositionEditData = z.infer<typeof positionEditSchema>;
export type PositionDescriptionInput = z.infer<
  typeof positionDescriptionSchema
>;
