import { z } from "zod";
import { baseSchemas } from "./base";
import { questionSchemas } from "./question";

// ====================
// UNIFIED EXERCISE SCHEMAS
// ====================
// Consolidated exercise schemas providing a single source of truth.
// Schemas are organized by their purpose:
// - AI output: aiExerciseGenerationSchema
// - Generation: exerciseGenerationConfigSchema, exerciseGenerationFormSchema,
//   generateExerciseSchema
// - Editor + save: exerciseEditorSchema, saveExerciseSchema

// AI Generation schema - only includes fields that the AI should generate
// This schema excludes backend-managed fields like IDs, timestamps, etc.
export const aiExerciseGenerationSchema = z.object({
  title: baseSchemas.title,
  questions: z.array(questionSchemas.flexible),
  timeLimit: z.number().nullable().optional(),
  difficulty: baseSchemas.difficulty.optional(),
  instructions: baseSchemas.instructions.optional(),
});

// Generation configuration - shared across all generation contexts
export const exerciseGenerationConfigSchema = z.object({
  exerciseTitle: baseSchemas.title,
  difficulty: baseSchemas.difficulty,
  questionCount: baseSchemas.questionCount,
  instructions: baseSchemas.instructions,

  // Question type inclusion flags
  includeMultipleChoice: z.boolean(),
  includeOpenQuestions: z.boolean(),
  includeCodeSnippets: z.boolean(),
  includeBehavioralScenarios: z.boolean(),

  // Optional generation parameters
  specificModel: z.string().optional(),
  previousQuestions: z
    .array(
      z.object({
        question: z.string().min(1, "Il testo della domanda è obbligatorio"),
        type: z.string().optional(),
      }),
    )
    .optional(),
});

// Generation dialog form: generation config plus the time limit controls
export const exerciseGenerationFormSchema = exerciseGenerationConfigSchema.extend({
  enableTimeLimit: z.boolean(),
  timeLimit: z.number().min(5).max(120),
});

/** Starting values of the generation form of a position (no model choice) */
export function exerciseGenerationDefaults(position: {
  title: string;
  experienceLevel: string;
}): Omit<ExerciseGenerationFormData, "specificModel" | "previousQuestions"> {
  return {
    exerciseTitle: `Esercizio per ${position.title} (${position.experienceLevel})`,
    instructions: "",
    questionCount: 10,
    includeMultipleChoice: true,
    includeOpenQuestions: true,
    includeCodeSnippets: true,
    includeBehavioralScenarios: false,
    difficulty: 3,
    timeLimit: 30,
    enableTimeLimit: true,
  };
}

// Input of generateNewExerciseAction
export const generateExerciseSchema = exerciseGenerationConfigSchema.extend({
  positionId: baseSchemas.id,
});

// Exercise editor form (create and edit). positionId is only needed on create.
export const exerciseEditorSchema = z.object({
  title: baseSchemas.title,
  positionId: baseSchemas.id.optional(),
  timeLimit: baseSchemas.timeLimit,
  questions: z
    .array(questionSchemas.flexible)
    .min(1, "Almeno una domanda è obbligatoria")
    .refine(
      (questions) => questions.filter((q) => q.type === "codebase").length <= 1,
      {
        message: "Un esercizio può contenere al massimo una domanda Codebase",
      },
    ),
});

// Input of upsertExerciseAction: with exerciseId it updates, without it creates. The
// phase is required for an exercise.
export const saveExerciseSchema = exerciseEditorSchema
  .extend({
    exerciseId: baseSchemas.id.optional(),
    positionPhaseId: z.string().min(1).optional(),
  })
  .refine((data) => Boolean(data.exerciseId || data.positionPhaseId), {
    message: "La fase è obbligatoria per creare un esercizio",
    path: ["positionPhaseId"],
  });

// NOTE: Entity types are defined in lib/data/exercises.ts.
// This file contains ONLY validation schemas, not entity definitions.

export type ExerciseGenerationFormData = z.infer<typeof exerciseGenerationFormSchema>;
export type GenerateExerciseInput = z.infer<typeof generateExerciseSchema>;
export type ExerciseEditorData = z.infer<typeof exerciseEditorSchema>;
export type SaveExerciseInput = z.infer<typeof saveExerciseSchema>;
