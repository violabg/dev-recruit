import { z } from "zod";

// ====================
// EXERCISE_ATTEMPT ANSWER SCHEMAS
// ====================
// Shared schemas for the candidate answering an exercise attempt question.
// The answer is either an open text, the index of a chosen option or a code
// snippet, so the action and the form validate the same union.

export const exerciseAttemptAnswerSchema = z.union([
  z.string().min(1, "La risposta non può essere vuota"),
  z.number().int().min(0, "L'indice della risposta non è valido"),
  z.object({
    code: z.string().min(1, "Il codice non può essere vuoto"),
  }),
]);

export const submitAnswerSchema = z.object({
  token: z.string().min(1, "Il token dell'esercizio è obbligatorio"),
  questionId: z.string().min(1, "La domanda è obbligatoria"),
  answer: exerciseAttemptAnswerSchema,
});

export const transcriptionRequestSchema = z.object({
  token: z.string().min(1, "Il token dell'esercizio è obbligatorio"),
});

// ====================
// TYPE EXPORTS
// ====================

export type ExerciseAttemptAnswer = z.infer<typeof exerciseAttemptAnswerSchema>;
