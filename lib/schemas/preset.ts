import { z } from "zod";
import { baseSchemas } from "./base";

// An omitted field stays undefined (an edit keeps the stored value); one sent
// empty becomes null, or an empty list, and empties the stored value.

const optionalTrimmedString = (max = 255) =>
  z
    .string()
    .max(max)
    .nullish()
    .transform((value) =>
      value === undefined ? undefined : value?.trim() || null,
    );

const optionalStringArray = z.array(z.string().trim().min(1)).optional();

const optionalEnum = <T extends string>(schema: z.ZodType<T, any, any>) =>
  z.preprocess((value) => (value === "" ? null : value), schema.nullish());

// Preset schema for CRUD operations
export const presetSchema = z.object({
  id: baseSchemas.id,
  name: z.string().min(1, "Il nome del preset è obbligatorio").max(100),
  label: z.string().min(1, "L'etichetta è obbligatoria").max(100),
  description: optionalTrimmedString(500),
  icon: z.string().min(1, "Il nome dell'icona è obbligatorio"),
  questionType: baseSchemas.aiQuestionType,
  instructions: optionalTrimmedString(1000),
  focusAreas: optionalStringArray,
  distractorComplexity: optionalEnum(baseSchemas.distractorComplexity),
  expectedResponseLength: optionalEnum(baseSchemas.expectedResponseLength),
  evaluationCriteria: optionalStringArray,
  language: optionalTrimmedString(100),
  bugType: optionalEnum(baseSchemas.bugType),
  codeComplexity: optionalEnum(baseSchemas.codeComplexity),
  includeComments: z.boolean().nullish(),
  tags: z.array(z.string().min(1).max(50)).min(1, "Serve almeno un tag"),
  difficulty: z.number().int().min(1).max(5),
  isDefault: z.boolean().optional(),
});

// NOTE: Entity type `Preset` is defined in lib/data/presets.ts (re-exported from Prisma).
// This file contains ONLY validation schemas for form inputs and API requests.

// Schema for creating a new preset (form validation)
export const createPresetSchema = presetSchema.omit({ id: true });

// Schema for updating a preset (partial validation)
export const updatePresetSchema = presetSchema.partial();

// Type exports - validation input types only
export type CreatePresetInput = z.infer<typeof createPresetSchema>;
export type UpdatePresetInput = z.infer<typeof updatePresetSchema>;
