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

/** An interviewer's own points of the session's exercise, by question id */
export const answerPointsSchema = z.record(
  z.string(),
  z.object({ score: baseSchemas.score }),
);

/** The AI's proposals an interviewer asked for, by question id */
export const answerProposalsSchema = z.record(
  z.string(),
  evaluationResultSchema,
);

/** The points and the proposals as a feedback stores them; null when there are none */
export const parseScoring = (stored: {
  exerciseScores: unknown;
  exerciseProposals: unknown;
}): {
  exerciseScores: AnswerPoints | null;
  exerciseProposals: AnswerProposals | null;
} => ({
  exerciseScores: answerPointsSchema.safeParse(stored.exerciseScores).data ?? null,
  exerciseProposals:
    answerProposalsSchema.safeParse(stored.exerciseProposals).data ?? null,
});

export const saveExerciseScoresSchema = z.object({
  sessionId: baseSchemas.id,
  scores: answerPointsSchema,
});

// ====================
// TYPE EXPORTS
// ====================

export type EvaluationResult = z.infer<typeof evaluationResultSchema>;
export type AnswerPoints = z.infer<typeof answerPointsSchema>;
export type AnswerProposals = z.infer<typeof answerProposalsSchema>;
export type ResumeEvaluationResult = z.infer<
  typeof resumeEvaluationResultSchema
>;
