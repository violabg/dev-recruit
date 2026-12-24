import { z } from "zod";
import { baseSchemas } from "./base";

// ====================
// EVALUATION SCHEMAS
// ====================

export const evaluationResultSchema = z.object({
  evaluation: z
    .string()
    .describe("Una valutazione dettagliata della risposta del candidato"),
  score: baseSchemas.score.describe(
    "Un punteggio da 0 a 10, dove 10 è una risposta perfetta",
  ),
  strengths: z
    .array(z.string())
    .describe("I punti di forza della risposta del candidato"),
  weaknesses: z
    .array(z.string())
    .describe("Le aree di miglioramento nella risposta del candidato"),
});

// Shape the model returns for a CV evaluation
export const resumeEvaluationResultSchema = z.object({
  evaluation: z.string(),
  strengths: z.array(z.string()),
  weaknesses: z.array(z.string()),
  recommendation: z.string(),
  fitScore: z.number().min(0).max(100),
});

// Body of POST /api/evaluations/stream
export const resumeEvaluationRequestSchema = z.object({
  candidateId: baseSchemas.id,
  positionId: baseSchemas.id,
});

// Stored shape of Evaluation.answerEvaluations (keyed by Question id)
export const answerEvaluationSchema = z.object({
  score: baseSchemas.score,
  strengths: z.array(z.string()),
  weaknesses: z.array(z.string()),
});

/** An interviewer's own points of the session's exercise, by question id */
export const saveExerciseScoresSchema = z.object({
  sessionId: baseSchemas.id,
  scores: z.record(z.string(), answerEvaluationSchema),
});

export const answerEvaluationsSchema = z.record(
  z.string(),
  answerEvaluationSchema,
);

// ====================
// TYPE EXPORTS
// ====================

export type EvaluationResult = z.infer<typeof evaluationResultSchema>;
export type AnswerEvaluations = z.infer<typeof answerEvaluationsSchema>;
export type ResumeEvaluationResult = z.infer<
  typeof resumeEvaluationResultSchema
>;
