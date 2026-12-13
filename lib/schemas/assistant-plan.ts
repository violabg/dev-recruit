import { z } from "zod";
import { baseSchemas } from "./base";
import { meetingLinkSchema, SESSION_ITEM_ORIGIN_VALUES } from "./session";

// ====================
// ASSISTANT WORKFLOW PLAN SCHEMAS
// ====================
// Typed, validated multi-step plans proposed by the in-app assistant and
// executed step-by-step through a server action after explicit user approval.

const stepRefOrIdSchema = z
  .string()
  .trim()
  .min(1, "Identificativo o riferimento passaggio obbligatorio")
  .max(200);

const stepMetaFields = {
  id: z
    .string()
    .trim()
    .min(1, "ID passaggio obbligatorio")
    .max(40)
    .regex(/^[a-zA-Z0-9_-]+$/, "ID passaggio non valido"),
  label: z
    .string()
    .trim()
    .min(3, "Descrizione passaggio obbligatoria")
    .max(200),
  details: z.array(z.string().trim().min(1).max(200)).max(6).optional(),
  warning: z.string().trim().min(1).max(300).optional(),
};

export const createPositionStepSchema = z.object({
  ...stepMetaFields,
  action: z.literal("create_position"),
  params: z.object({
    title: z.string().trim().min(2, "Il titolo deve avere almeno 2 caratteri").max(200),
    description: z.string().trim().max(10000).optional(),
    engagementType: z.enum(["internal", "external"]),
    pathTemplateId: z.string().trim().min(1).optional(),
    ownerId: z.string().trim().min(1).optional(),
    experienceLevel: z.string().trim().max(100).optional(),
    skills: z.array(z.string().trim().min(1).max(100)).max(30).optional(),
    softSkills: z.array(z.string().trim().min(1).max(100)).max(30).optional(),
    contractType: z.string().trim().max(100).optional(),
  }),
});

export const publishPositionStepSchema = z.object({
  ...stepMetaFields,
  action: z.literal("publish_position"),
  params: z.object({
    positionId: stepRefOrIdSchema,
  }),
});

export const addPositionPhaseStepSchema = z.object({
  ...stepMetaFields,
  action: z.literal("add_position_phase"),
  params: z.object({
    positionId: stepRefOrIdSchema,
    name: z
      .string()
      .trim()
      .min(2, "Il nome della fase deve avere almeno 2 caratteri")
      .max(80),
    type: z.enum(["screening", "technical", "final"]),
  }),
});

export const preparePhaseStepSchema = z.object({
  ...stepMetaFields,
  action: z.literal("prepare_phase"),
  params: z
    .object({
      positionPhaseId: stepRefOrIdSchema,
      addInterviewerIds: z.array(baseSchemas.id).max(10).optional(),
      addChecklistItems: z
        .array(
          z
            .string()
            .trim()
            .min(3, "Ogni voce deve avere almeno 3 caratteri")
            .max(500),
        )
        .max(30)
        .optional(),
      addQuestions: z
        .array(
          z
            .string()
            .trim()
            .min(3, "Ogni domanda deve avere almeno 3 caratteri")
            .max(500),
        )
        .max(30)
        .optional(),
    })
    .refine(
      (params) =>
        (params.addInterviewerIds?.length ?? 0) > 0 ||
        (params.addChecklistItems?.length ?? 0) > 0 ||
        (params.addQuestions?.length ?? 0) > 0,
      {
        message:
          "Specifica almeno un intervistatore, una voce di checklist o una domanda",
      },
    ),
});

export const addCandidatesToPositionStepSchema = z.object({
  ...stepMetaFields,
  action: z.literal("add_candidates_to_position"),
  params: z.object({
    positionId: stepRefOrIdSchema,
    candidateIds: z
      .array(baseSchemas.id)
      .min(1, "Seleziona almeno un candidato")
      .max(20, "Puoi associare al massimo 20 candidati alla volta"),
  }),
});

export const advanceTriageStepSchema = z.object({
  ...stepMetaFields,
  action: z.literal("advance_triage"),
  params: z.object({
    applicationId: stepRefOrIdSchema,
    note: z.string().trim().max(2000).optional(),
  }),
});

export const scheduleSessionStepSchema = z.object({
  ...stepMetaFields,
  action: z.literal("schedule_session"),
  params: z.object({
    applicationPhaseId: stepRefOrIdSchema,
    scheduledAt: z.iso.datetime({ offset: true, error: "Data e ora non valide" }),
    durationMinutes: z
      .number()
      .int()
      .min(10, "Durata minima 10 minuti")
      .max(480, "Durata massima 480 minuti")
      .default(60),
    interviewerIds: z
      .array(baseSchemas.id)
      .min(1, "Aggiungi almeno un intervistatore")
      .max(10, "Al massimo 10 intervistatori")
      .refine((ids) => new Set(ids).size === ids.length, {
        message: "Un intervistatore è indicato più volte",
      }),
    meetingUrl: z.union([meetingLinkSchema, z.literal("")]).optional(),
  }),
});

export const saveSessionQuestionsStepSchema = z.object({
  ...stepMetaFields,
  action: z.literal("save_session_questions"),
  params: z.object({
    sessionId: stepRefOrIdSchema,
    mode: z.enum(["append", "replace"]).default("append"),
    questions: z
      .array(
        z.object({
          text: z
            .string()
            .trim()
            .min(5, "La domanda deve avere almeno 5 caratteri")
            .max(500),
          origin: z.enum(SESSION_ITEM_ORIGIN_VALUES).default("manual"),
          sourceRef: z.string().trim().max(500).optional(),
        }),
      )
      .min(1, "Inserisci almeno una domanda")
      .max(15, "Al massimo 15 domande personalizzate"),
  }),
});

export const assistantPlanStepSchema = z.discriminatedUnion("action", [
  createPositionStepSchema,
  publishPositionStepSchema,
  addPositionPhaseStepSchema,
  preparePhaseStepSchema,
  addCandidatesToPositionStepSchema,
  advanceTriageStepSchema,
  scheduleSessionStepSchema,
  saveSessionQuestionsStepSchema,
]);

export const assistantPlanSchema = z
  .object({
    title: z.string().trim().min(3, "Titolo del piano obbligatorio").max(160),
    summary: z.string().trim().min(3, "Riepilogo obbligatorio").max(400),
    steps: z
      .array(assistantPlanStepSchema)
      .min(1, "Il piano deve contenere almeno un passaggio")
      .max(10, "Un piano può contenere al massimo 10 passaggi"),
  })
  .refine(
    (plan) => new Set(plan.steps.map((step) => step.id)).size === plan.steps.length,
    { message: "Gli identificativi dei passaggi devono essere univoci" },
  );

export const assistantStepOutputDataSchema = z.object({
  positionId: z.string().optional(),
  positionPhaseId: z.string().optional(),
  phases: z
    .array(
      z.object({
        positionPhaseId: z.string(),
        name: z.string(),
        type: z.string(),
        order: z.number(),
      }),
    )
    .optional(),
  applicationId: z.string().optional(),
  applicationPhaseId: z.string().optional(),
  createdApplications: z
    .array(
      z.object({
        candidateId: z.string(),
        applicationId: z.string(),
      }),
    )
    .optional(),
  sessionId: z.string().optional(),
});

export const executeAssistantPlanStepSchema = z.object({
  step: assistantPlanStepSchema,
  priorOutputs: z.record(z.string(), assistantStepOutputDataSchema).default({}),
});

export type AssistantPlanStep = z.infer<typeof assistantPlanStepSchema>;
export type AssistantPlan = z.infer<typeof assistantPlanSchema>;
export type AssistantStepOutputData = z.infer<
  typeof assistantStepOutputDataSchema
>;
export type ExecuteAssistantPlanStepInput = z.infer<
  typeof executeAssistantPlanStepSchema
>;

export type AssistantStepExecutionResult = {
  stepId: string;
  summary: string;
  path?: string;
  data: AssistantStepOutputData;
};

/**
 * Resolves either a literal entity ID or a `$step:<stepId>.<selector>`
 * placeholder against the outputs of previously completed plan steps.
 * Returns `{ ok: true, value }` or `{ ok: false, error }` with an Italian
 * message so callers can surface it as a `UserError`.
 */
export function resolvePlanReference(
  refOrId: string,
  priorOutputs: Record<string, AssistantStepOutputData>,
): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = refOrId.trim();
  if (!trimmed.startsWith("$step:")) {
    return { ok: true, value: trimmed };
  }

  const body = trimmed.slice("$step:".length);
  const dotIndex = body.indexOf(".");
  if (dotIndex <= 0) {
    return { ok: false, error: `Riferimento passaggio non valido: ${trimmed}` };
  }

  const stepId = body.slice(0, dotIndex);
  const selector = body.slice(dotIndex + 1);
  const output = priorOutputs[stepId];

  if (!output) {
    return {
      ok: false,
      error: `Il passaggio precedente "${stepId}" non è stato completato.`,
    };
  }

  if (selector === "positionId") {
    return output.positionId
      ? { ok: true, value: output.positionId }
      : { ok: false, error: `Nessuna posizione prodotta dal passaggio "${stepId}".` };
  }

  if (selector === "positionPhaseId") {
    return output.positionPhaseId
      ? { ok: true, value: output.positionPhaseId }
      : { ok: false, error: `Nessuna fase prodotta dal passaggio "${stepId}".` };
  }

  if (selector === "applicationPhaseId") {
    return output.applicationPhaseId
      ? { ok: true, value: output.applicationPhaseId }
      : {
          ok: false,
          error: `Nessuna fase di candidatura prodotta dal passaggio "${stepId}".`,
        };
  }

  if (selector === "sessionId") {
    return output.sessionId
      ? { ok: true, value: output.sessionId }
      : { ok: false, error: `Nessuna sessione prodotta dal passaggio "${stepId}".` };
  }

  if (selector === "applicationId") {
    if (output.applicationId) {
      return { ok: true, value: output.applicationId };
    }
    if (output.createdApplications?.length === 1) {
      return { ok: true, value: output.createdApplications[0].applicationId };
    }
    return {
      ok: false,
      error: `Nessuna candidatura univoca prodotta dal passaggio "${stepId}".`,
    };
  }

  if (selector.startsWith("phaseByIndex:")) {
    const rawIdx = selector.slice("phaseByIndex:".length);
    const idx = Number.parseInt(rawIdx, 10);
    const phase =
      Number.isInteger(idx) && idx >= 0 ? output.phases?.[idx] : undefined;
    return phase
      ? { ok: true, value: phase.positionPhaseId }
      : {
          ok: false,
          error: `Fase #${rawIdx} non trovata nel passaggio "${stepId}".`,
        };
  }

  if (selector.startsWith("phaseByName:")) {
    const query = selector.slice("phaseByName:".length).trim().toLowerCase();
    const phases = output.phases ?? [];
    const exact = phases.find((p) => p.name.trim().toLowerCase() === query);
    const partial =
      exact ??
      phases.find((p) => p.name.trim().toLowerCase().includes(query)) ??
      phases.find((p) => p.type.toLowerCase() === query);
    return partial
      ? { ok: true, value: partial.positionPhaseId }
      : {
          ok: false,
          error: `Fase "${selector.slice("phaseByName:".length)}" non trovata nel passaggio "${stepId}".`,
        };
  }

  if (selector.startsWith("applicationByCandidate:")) {
    const candidateId = selector.slice("applicationByCandidate:".length).trim();
    const match = output.createdApplications?.find(
      (entry) => entry.candidateId === candidateId,
    );
    return match
      ? { ok: true, value: match.applicationId }
      : {
          ok: false,
          error: `Candidatura non trovata per il candidato nel passaggio "${stepId}".`,
        };
  }

  return { ok: false, error: `Selettore passaggio non supportato: ${selector}` };
}
