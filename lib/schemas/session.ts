import { z } from "zod";
import { baseSchemas } from "./base";
import { practicalInfoSchema } from "./application";

// ====================
// SESSION SCHEMAS
// ====================
// Sessions of an application phase, personalized questions, feedbacks, the
// exercise attempt and dictation.

export const SESSION_STATUS_VALUES = [
  "scheduled",
  "in_progress",
  "completed",
  "cancelled",
  "no_show",
] as const;
export type SessionStatus = (typeof SESSION_STATUS_VALUES)[number];

export const ACTIVE_SESSION_STATUSES = ["scheduled", "in_progress"] as const;

/**
 * A meeting link: a URL with no whitespace or control character, which
 * `z.url()` alone accepts and the calendar invite cannot hold.
 */
export const meetingLinkSchema = z
  .url("Link della riunione non valido")
  .refine((link) => !/[\s\u0000-\u001f\u007f]/.test(link), {
    message: "Link della riunione non valido",
  });

export const SESSION_FEEDBACK_STATUS_VALUES = ["draft", "submitted"] as const;
export type SessionFeedbackStatus =
  (typeof SESSION_FEEDBACK_STATUS_VALUES)[number];

export const MAX_SESSION_MINUTES = 480;

const sessionWhenSchema = {
  scheduledAt: z.iso.datetime({ offset: true, error: "Data e ora non valide" }),
  durationMinutes: z
    .number()
    .int()
    .min(10, "Durata minima 10 minuti")
    .max(MAX_SESSION_MINUTES, `Durata massima ${MAX_SESSION_MINUTES} minuti`),
  meetingUrl: z.union([meetingLinkSchema, z.literal("")]).optional(),
  interviewerIds: z
    .array(baseSchemas.id)
    .min(1, "Aggiungi almeno un intervistatore")
    .max(10, "Al massimo 10 intervistatori")
    .refine((ids) => new Set(ids).size === ids.length, {
      message: "Un intervistatore è indicato più volte",
    }),
};

export const scheduleSessionSchema = z.object({
  applicationPhaseId: baseSchemas.id,
  ...sessionWhenSchema,
});

export type ScheduleSessionInput = z.infer<typeof scheduleSessionSchema>;

export const rescheduleSessionSchema = z.object({
  sessionId: baseSchemas.id,
  ...sessionWhenSchema,
});

export type RescheduleSessionInput = z.infer<typeof rescheduleSessionSchema>;

/** A planned time and its panel, to look for other sessions at that time */
export const interviewerOverlapsSchema = z.object({
  scheduledAt: sessionWhenSchema.scheduledAt,
  durationMinutes: sessionWhenSchema.durationMinutes,
  interviewerIds: sessionWhenSchema.interviewerIds,
  /** The session being rescheduled, which never overlaps itself */
  sessionId: baseSchemas.id.optional(),
});

export type InterviewerOverlapsInput = z.infer<typeof interviewerOverlapsSchema>;

export const sessionIdSchema = z.object({ sessionId: baseSchemas.id });

export type SessionIdInput = z.infer<typeof sessionIdSchema>;

// ====================
// PERSONALIZED QUESTIONS
// ====================

export const SESSION_ITEM_ORIGIN_VALUES = [
  "cv",
  "resume_gap",
  "manual",
] as const;

export const sessionQuestionSchema = z.object({
  text: z
    .string()
    .trim()
    .min(5, "La domanda deve avere almeno 5 caratteri")
    .max(500),
  origin: z.enum(SESSION_ITEM_ORIGIN_VALUES),
  sourceRef: z.string().max(500).optional(),
});

export const saveSessionQuestionsSchema = z.object({
  sessionId: baseSchemas.id,
  questions: z
    .array(sessionQuestionSchema)
    .max(15, "Al massimo 15 domande personalizzate"),
});

export type SaveSessionQuestionsInput = z.infer<
  typeof saveSessionQuestionsSchema
>;

export const aiSessionQuestionsSchema = z.object({
  questions: z.array(
    z.object({
      text: z.string(),
      origin: z.enum(["cv", "resume_gap"]),
      sourceRef: z.string(),
    }),
  ),
});

export type AiSessionQuestions = z.infer<typeof aiSessionQuestionsSchema>;

// ====================
// SESSION FEEDBACK
// ====================

export const EXERCISE_OUTCOME_VALUES = [
  "positive",
  "partial",
  "negative",
  "not_taken",
] as const;
export type ExerciseOutcome = (typeof EXERCISE_OUTCOME_VALUES)[number];

/** Whether the interviewer would go on with the candidate */
export const ADVANCE_OPINION_VALUES = ["yes", "unsure", "no"] as const;
export type AdvanceOpinion = (typeof ADVANCE_OPINION_VALUES)[number];

export const feedbackItemInputSchema = z.object({
  id: baseSchemas.id,
  checked: z.boolean(),
  note: z.string().trim().max(4000).optional(),
});

export const sessionFeedbackFormSchema = z.object({
  items: z.array(feedbackItemInputSchema).max(60),
  notes: z.string().max(8000).optional(),
  opinion: z.enum(ADVANCE_OPINION_VALUES).optional(),
  exerciseOutcome: z.enum(EXERCISE_OUTCOME_VALUES).optional(),
  practicalInfo: practicalInfoSchema.optional(),
});

export const saveSessionFeedbackSchema = sessionFeedbackFormSchema.extend({
  sessionId: baseSchemas.id,
});

export type SaveSessionFeedbackInput = z.infer<
  typeof saveSessionFeedbackSchema
>;

export const dictationRequestSchema = z.object({
  field: z.string().min(1).max(80),
});
