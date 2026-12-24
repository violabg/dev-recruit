import { z } from "zod";
import { baseSchemas } from "./base";

// ====================
// APPLICATION SCHEMAS
// ====================
// A candidacy: one candidate for one position. The stage lives here, never
// on the candidate.

export const APPLICATION_STAGE_VALUES = [
  "triage",
  "in_phases",
  "hired",
  "engaged",
  "rejected",
] as const;

export const applicationStageSchema = z.enum(APPLICATION_STAGE_VALUES, {
  error: () => "Stato della candidatura non valido",
});

export type ApplicationStage = z.infer<typeof applicationStageSchema>;

export const reasonNoteSchema = z.object({
  reasonId: z.string().min(1, "Scegli un motivo"),
  note: z
    .string()
    .trim()
    .max(2000, "La nota può avere al massimo 2000 caratteri")
    .optional(),
});

export type ReasonNoteInput = z.infer<typeof reasonNoteSchema>;

export const triageApplicationSchema = z.discriminatedUnion("outcome", [
  z.object({
    applicationId: baseSchemas.id,
    outcome: z.literal("in_selection"),
    note: z.string().trim().max(2000).optional(),
  }),
  z.object({
    applicationId: baseSchemas.id,
    outcome: z.literal("rejected"),
  }).extend(reasonNoteSchema.shape),
]);

export type TriageApplicationInput = z.infer<typeof triageApplicationSchema>;

export const addApplicationToPositionSchema = z.object({
  applicationId: baseSchemas.id,
  positionId: baseSchemas.id,
});

export type AddApplicationToPositionInput = z.infer<
  typeof addApplicationToPositionSchema
>;

export const candidateNotifiedSchema = z.object({
  applicationId: baseSchemas.id,
  notified: z.boolean(),
});

export type CandidateNotifiedInput = z.infer<typeof candidateNotifiedSchema>;

export const addCandidatesToPositionSchema = z.object({
  positionId: baseSchemas.id,
  candidateIds: z
    .array(baseSchemas.id)
    .min(1, { error: "Seleziona almeno un candidato." })
    .max(50, { error: "Massimo 50 candidati per volta." }),
});

export type AddCandidatesToPositionInput = z.infer<
  typeof addCandidatesToPositionSchema
>;

// ====================
// PRACTICAL INFORMATION
// ====================

export const WORK_MODE_VALUES = ["onsite", "hybrid", "remote"] as const;

export const practicalInfoSchema = z.object({
  expectedCompensation: z
    .number()
    .int()
    .min(0, "Valore non valido")
    .max(10_000_000, "Valore non valido")
    .optional(),
  noticePeriod: z.string().trim().max(120).optional(),
  availableFrom: z.iso.date({ error: "Data non valida" }).optional(),
  workMode: z
    .enum(WORK_MODE_VALUES, { error: () => "Modalità non valida" })
    .optional(),
  location: z.string().trim().max(120).optional(),
});

export type PracticalInfo = z.infer<typeof practicalInfoSchema>;

/** Practical information as stored: null when missing or not readable */
export const parsePracticalInfo = (stored: unknown): PracticalInfo | null =>
  practicalInfoSchema.safeParse(stored).data ?? null;

export const updatePracticalInfoSchema = z.object({
  applicationId: baseSchemas.id,
  practicalInfo: practicalInfoSchema,
});

export type UpdatePracticalInfoInput = z.infer<
  typeof updatePracticalInfoSchema
>;

export const importPracticalInfoValueSchema = z.object({
  applicationId: baseSchemas.id,
  feedbackId: baseSchemas.id,
  field: practicalInfoSchema.keyof(),
});

export type ImportPracticalInfoValueInput = z.infer<
  typeof importPracticalInfoValueSchema
>;

// ====================
// DECISION SCHEMAS
// ====================

export const DECISION_OUTCOME_VALUES = [
  "hired",
  "engaged",
  "rejected",
] as const;

export const decisionOutcomeSchema = z.enum(DECISION_OUTCOME_VALUES, {
  error: () => "Esito della decisione non valido",
});

export type DecisionOutcomeValue = z.infer<typeof decisionOutcomeSchema>;

export const recordApplicationDecisionSchema = z
  .object({
    applicationId: baseSchemas.id,
    outcome: decisionOutcomeSchema,
    reasonId: z.string().min(1).optional(),
    note: z.string().trim().max(2000).optional(),
    salary: z.number().int().min(0).optional(),
    contractType: z.string().trim().min(1).max(120).optional(),
    dailyRate: z.number().int().min(0).optional(),
    durationMonths: z.number().int().min(1).max(120).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.outcome === "rejected" && !v.reasonId) {
      ctx.addIssue({
        code: "custom",
        path: ["reasonId"],
        message: "Scegli un motivo",
      });
    }
    if (v.outcome === "hired" && (v.salary === undefined || !v.contractType)) {
      ctx.addIssue({
        code: "custom",
        path: ["salary"],
        message: "Indica RAL e contratto",
      });
    }
    if (
      v.outcome === "engaged" &&
      (v.dailyRate === undefined || v.durationMonths === undefined)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["dailyRate"],
        message: "Indica tariffa e durata",
      });
    }
  });

export type RecordApplicationDecisionInput = z.infer<
  typeof recordApplicationDecisionSchema
>;
