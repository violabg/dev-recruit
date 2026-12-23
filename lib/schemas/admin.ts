import { z } from "zod";
import {
  applicationStageSchema,
  decisionOutcomeSchema,
  practicalInfoSchema,
} from "./application";
import {
  APPLICATION_PHASE_STATUS_VALUES,
  PHASE_OUTCOME_VALUES,
} from "./application-phase";
import {
  ADVANCE_OPINION_VALUES,
  SESSION_STATUS_VALUES,
  EXERCISE_OUTCOME_VALUES,
  meetingLinkSchema,
} from "./session";

// ====================
// ADMIN CORRECTION SCHEMAS
// ====================
// Plain per-entity forms of the admin area. They accept any state: the flow's
// state rules bind the working area only. Imports go straight to the source
// modules, never through the barrel, to avoid an import cycle.

export const adminPositionFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, { error: "Il titolo deve avere almeno 2 caratteri" })
    .max(200, { error: "Massimo 200 caratteri" }),
  description: z
    .string()
    .trim()
    .max(5000, { error: "Massimo 5000 caratteri" })
    .nullable(),
  status: z.enum(["draft", "open", "closed"], { error: "Stato non valido" }),
  ownerId: z.string().min(1, { error: "Scegli un responsabile" }),
  engagementType: z.enum(["internal", "external"], {
    error: "Scegli il tipo di ingaggio",
  }),
  experienceLevel: z.string().trim().max(100).optional(),
  skills: z.array(z.string().trim().min(1)).max(30).optional(),
  softSkills: z.array(z.string().trim().min(1)).max(30).optional(),
  contractType: z.string().trim().max(100).optional(),
});

export const adminCandidateFormSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(1, { error: "Inserisci il nome" })
    .max(100),
  lastName: z
    .string()
    .trim()
    .min(1, { error: "Inserisci il cognome" })
    .max(100),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: "Email non valida" })),
  doNotContact: z.boolean(),
  doNotContactNote: z
    .string()
    .trim()
    .max(500, { error: "Massimo 500 caratteri" })
    .nullable(),
});

export const adminApplicationFormSchema = z.object({
  stage: applicationStageSchema,
  triageReasonId: z.string().nullable(),
  triageNote: z.string().max(2000).nullable(),
  practicalInfo: practicalInfoSchema.nullable(),
});

export type AdminApplicationFormData = z.infer<
  typeof adminApplicationFormSchema
>;

export const adminApplicationPhaseFormSchema = z.object({
  status: z.enum(APPLICATION_PHASE_STATUS_VALUES),
  outcome: z.enum(PHASE_OUTCOME_VALUES).nullable(),
  reasonId: z.string().nullable(),
  note: z.string().max(2000).nullable(),
});

export type AdminApplicationPhaseFormData = z.infer<
  typeof adminApplicationPhaseFormSchema
>;

/** Each outcome has its own terms: those of another one are dropped */
export const adminDecisionFormSchema = z
  .object({
    decision: decisionOutcomeSchema.nullable(),
    decisionReasonId: z.string().nullable(),
    decisionNote: z.string().max(2000).nullable(),
    decisionSalary: z.number().int().min(0).nullable(),
    decisionContractType: z.string().max(120).nullable(),
    decisionDailyRate: z.number().int().min(0).nullable(),
    decisionDurationMonths: z.number().int().min(1).max(120).nullable(),
  })
  .transform((values) => {
    const only = <T>(outcome: typeof values.decision, value: T) =>
      values.decision === outcome ? value : null;
    return {
      decision: values.decision,
      decisionNote: values.decision ? values.decisionNote : null,
      decisionReasonId: only("rejected", values.decisionReasonId),
      decisionSalary: only("hired", values.decisionSalary),
      decisionContractType: only("hired", values.decisionContractType),
      decisionDailyRate: only("engaged", values.decisionDailyRate),
      decisionDurationMonths: only("engaged", values.decisionDurationMonths),
    };
  });

export type AdminDecisionFormData = z.infer<typeof adminDecisionFormSchema>;

export const adminExerciseFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, { error: "Il titolo deve avere almeno 2 caratteri" })
    .max(200),
  timeLimit: z
    .number()
    .int()
    .min(1, { error: "Minimo 1 minuto" })
    .max(480, { error: "Massimo 480 minuti" })
    .nullable(),
});

export const adminSessionFormSchema = z.object({
  scheduledAt: z.iso.datetime({ offset: true, error: "Data e ora non valide" }),
  durationMinutes: z.number().int().min(10).max(480),
  meetingUrl: z.union([meetingLinkSchema, z.literal("")]).nullable(),
  status: z.enum(SESSION_STATUS_VALUES),
});

export type AdminSessionFormData = z.infer<typeof adminSessionFormSchema>;

export const adminFeedbackFormSchema = z.object({
  opinion: z.enum(ADVANCE_OPINION_VALUES).nullable(),
  notes: z.string().max(8000).nullable(),
  exerciseOutcome: z.enum(EXERCISE_OUTCOME_VALUES).nullable(),
  reopen: z.boolean(),
});

export type AdminFeedbackFormData = z.infer<typeof adminFeedbackFormSchema>;

// ====================
// TYPE EXPORTS
// ====================

export type AdminPositionFormData = z.infer<typeof adminPositionFormSchema>;
export type AdminCandidateFormData = z.infer<typeof adminCandidateFormSchema>;
export type AdminExerciseFormData = z.infer<typeof adminExerciseFormSchema>;
