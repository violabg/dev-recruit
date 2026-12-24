import { referenceCategories } from "@/lib/constants/reference-categories";
import { z } from "zod";
import { baseSchemas } from "./base";

export const referenceDataFormSchema = z.object({
  category: z.enum(referenceCategories, {
    error: "Categoria non valida",
  }),
  label: z.string().trim().min(1, { error: "L'etichetta è obbligatoria" }),
  isActive: z.boolean().default(true),
  order: z.number().int().default(0),
});

/** A new item: `confirmed` adds a known other name or a close spelling of an item */
export const createReferenceDataSchema = referenceDataFormSchema.extend({
  confirmed: z.boolean().default(false),
});

export const updateReferenceDataFormSchema = referenceDataFormSchema
  .partial()
  .extend({
    id: baseSchemas.id,
  });

export const reorderReferenceDataSchema = z.object({
  category: z.enum(referenceCategories),
  itemIds: z.array(baseSchemas.id),
});

export type ReferenceDataFormData = z.infer<typeof referenceDataFormSchema>;
/** Form-side shape: fields with defaults are optional before parsing */
export type ReferenceDataFormInput = z.input<typeof referenceDataFormSchema>;
