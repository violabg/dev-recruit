import { z } from "zod";
import { baseSchemas } from "./base";
import { phasePreparationProposalSchema } from "./phase-preparation";
import { positionFormSchema } from "./position";
import { exerciseEditorSchema } from "./exercise";
import { meetingLinkSchema } from "./session";

// ====================
// MCP TOOL INPUTS (read tools)
// ====================

/** "Le mie azioni" of the token user, as their own actor: no argument */
export const actionCenterInputSchema = z.object({});

export const listPositionsInputSchema = z.object({
  search: z.string().max(100, "Ricerca di al massimo 100 caratteri").optional(),
  status: z.enum(["draft", "open", "closed", "all"]).default("all"),
  mineOnly: z
    .boolean()
    .optional()
    .describe("true: solo le posizioni di cui l'utente è responsabile."),
  page: z.number().int().min(1, "La pagina parte da 1").default(1),
});

export const getPositionInputSchema = z.object({
  positionId: baseSchemas.id,
});

export const getApplicationInputSchema = z.object({
  applicationId: baseSchemas.id,
  includeCv: z
    .boolean()
    .default(false)
    .describe("true solo se l'utente chiede esplicitamente il testo del CV."),
});

export const listSessionsInputSchema = z.object({
  applicationId: baseSchemas.id.optional(),
  mineOnly: z
    .boolean()
    .default(false)
    .describe("true: solo le sessioni in cui l'utente è intervistatore."),
  from: z.iso
    .datetime({ offset: true, message: "Data di inizio non valida" })
    .optional(),
  to: z.iso
    .datetime({ offset: true, message: "Data di fine non valida" })
    .optional(),
});

export const getSessionInputSchema = z.object({
  sessionId: baseSchemas.id,
  includeCv: z
    .boolean()
    .default(false)
    .describe(
      "true per leggere il testo del CV, per esempio per proporre le domande personalizzate.",
    ),
});

export const getPhasePreparationInputSchema = z.object({
  positionPhaseId: baseSchemas.id,
});

export const getSchedulingOptionsInputSchema = z.object({
  applicationPhaseId: baseSchemas.id,
});

// ====================
// MCP TOOL INPUTS (draft and write tools)
// ====================

/** Same fields as the dashboard form; the position is created as a draft */
/**
 * Field descriptions shared by the position draft and the position form
 * widget. They reach every MCP client through the tool input schema.
 */
const POSITION_FIELD_HINTS = {
  description:
    "Descrizione chiara in italiano: responsabilità, contesto del team, cosa rende il ruolo interessante. Scrivila tu dagli appunti dell'utente. Mai requisiti discriminatori (età, genere, provenienza, stato civile).",
  experienceLevel:
    "Riprendi un livello già usato dalle posizioni simili (list_positions).",
} as const;

export const createPositionDraftInputSchema = positionFormSchema.extend({
  description: positionFormSchema.shape.description.describe(
    POSITION_FIELD_HINTS.description,
  ),
  experienceLevel: positionFormSchema.shape.experienceLevel.describe(
    POSITION_FIELD_HINTS.experienceLevel,
  ),
});

/**
 * What the assistant already knows of a new position, to prefill the form
 * widget: every field optional, nothing validated beyond its type (the form
 * validates on save).
 */
export const openPositionFormInputSchema = z.object({
  title: z.string().max(200, "Titolo di al massimo 200 caratteri").optional(),
  description: z
    .string()
    .max(10000, "Descrizione troppo lunga")
    .optional()
    .describe(POSITION_FIELD_HINTS.description),
  experienceLevel: z
    .string()
    .max(100)
    .optional()
    .describe(POSITION_FIELD_HINTS.experienceLevel),
  skills: z.array(z.string().max(100)).max(50).optional(),
  softSkills: z.array(z.string().max(100)).max(50).optional(),
  contractType: z.string().max(100).optional(),
});

/**
 * Generation parameters of an exercise the assistant already knows, to prefill
 * the exercise form widget: every one optional. The widget sends them back to
 * the assistant, which writes the questions and shows the preview.
 */
const EXERCISE_TIME_LIMIT_HINT = "Minuti; null senza limite.";

const PHASE_TEST_HINT =
  "La fase che riceve l'esercizio (get_position: fasi del percorso). L'esercizio è facoltativo e ogni fase ne ha al massimo uno.";

export const openExerciseFormInputSchema = z.object({
  positionPhaseId: baseSchemas.id.describe(PHASE_TEST_HINT),
  exerciseTitle: z.string().max(200, "Titolo di al massimo 200 caratteri").optional(),
  instructions: baseSchemas.instructions,
  questionCount: z.int().min(3).max(20).optional(),
  difficulty: baseSchemas.difficulty.optional().describe("Da 1 (facile) a 5 (difficile)."),
  includeMultipleChoice: z.boolean().optional(),
  includeOpenQuestions: z.boolean().optional(),
  includeCodeSnippets: z.boolean().optional(),
  includeBehavioralScenarios: z.boolean().optional(),
  timeLimit: z
    .int()
    .min(5)
    .max(120)
    .nullable()
    .optional()
    .describe(EXERCISE_TIME_LIMIT_HINT),
});

/** A new exercise of a position phase: same fields as the exercise editor */
export const exerciseDraftInputSchema = exerciseEditorSchema.extend({
  positionPhaseId: baseSchemas.id.describe(PHASE_TEST_HINT),
  timeLimit: exerciseEditorSchema.shape.timeLimit.describe(EXERCISE_TIME_LIMIT_HINT),
  questions: exerciseEditorSchema.shape.questions.describe(
    [
      "Domande sulle competenze della posizione e sul tipo della fase, al livello richiesto, senza riferimenti a candidati reali. Campi per tipo:",
      "- multiple_choice: question, options (almeno 4, ognuna di almeno 3 caratteri), correctAnswer (indice da 0 a 3), explanation facoltativa;",
      "- open_question: question, sampleAnswer, keywords facoltative;",
      "- code_snippet: question, codeSnippet, sampleSolution, language;",
      "- behavioral_scenario: question, sampleAnswer;",
      "- codebase (manuale, al massimo uno per esercizio, mostrato al candidato al termine delle altre domande): question, repositoryUrl (https://, http:// o git@...), explanation facoltativa, keywords facoltative, timeLimit facoltativo (10-240 minuti).",
    ].join("\n"),
  ),
});

/** The confirmed step of a draft: open a position in draft status */
export const publishDraftInputSchema = z.object({
  kind: z.enum(["position"], { error: "Tipo di bozza non valido" }),
  id: baseSchemas.id,
});

/**
 * The checklist and the questions the assistant proposes for a phase: the
 * whole list, which replaces the saved one when a person confirms it. The
 * preparation is shared by every candidate of the phase: nothing taken from
 * a candidate.
 */
export const phasePreparationDraftInputSchema = z.object({
  positionPhaseId: baseSchemas.id,
  items: phasePreparationProposalSchema.shape.items.describe(
    "L'elenco completo della preparazione: le voci da tenere e quelle nuove, in ordine. kind checklist = cosa verificare nella sessione, question = domanda da fare. Solo dalla descrizione della posizione e dal tipo della fase, mai da un candidato.",
  ),
  interviewerIds: z
    .array(baseSchemas.id)
    .max(10, "Al massimo 10 intervistatori")
    .optional()
    .describe(
      "Intervistatori predefiniti della fase (get_scheduling_options o get_phase_preparation). Se manca restano quelli salvati.",
    ),
});

/**
 * What the assistant already knows of a session to schedule, to prefill the
 * scheduling form widget: every field optional except the phase of the
 * application (the form validates on confirm).
 */
export const openScheduleFormInputSchema = z.object({
  applicationPhaseId: baseSchemas.id.describe(
    "La fase della candidatura da pianificare (get_application).",
  ),
  scheduledAt: z.iso
    .datetime({ offset: true, message: "Data e ora non valide" })
    .optional()
    .describe("Data e ora con fuso orario, per esempio 2026-12-01T10:00:00+01:00."),
  durationMinutes: z.int().min(10).max(480).optional(),
  meetingUrl: meetingLinkSchema.optional(),
  interviewerIds: z.array(baseSchemas.id).max(10).optional(),
});

// ====================
// MCP ADMIN ACTIONS
// ====================

export const setMcpEnabledSchema = z.boolean({
  error: "Valore dell'interruttore non valido",
});

export const setUserMcpDisabledSchema = z.object({
  userId: baseSchemas.id,
  disabled: z.boolean({ error: "Valore dell'interruttore non valido" }),
});

export const revokeMcpTokenSchema = baseSchemas.id;

export type SetUserMcpDisabledInput = z.infer<typeof setUserMcpDisabledSchema>;

export type ActionCenterInput = z.infer<typeof actionCenterInputSchema>;
export type ListPositionsInput = z.infer<typeof listPositionsInputSchema>;
export type GetPositionInput = z.infer<typeof getPositionInputSchema>;
export type GetApplicationInput = z.infer<typeof getApplicationInputSchema>;
export type ListSessionsInput = z.infer<typeof listSessionsInputSchema>;
export type GetSessionInput = z.infer<typeof getSessionInputSchema>;
export type GetPhasePreparationInput = z.infer<typeof getPhasePreparationInputSchema>;
export type GetSchedulingOptionsInput = z.infer<typeof getSchedulingOptionsInputSchema>;
export type PhasePreparationDraftInput = z.infer<typeof phasePreparationDraftInputSchema>;
export type OpenScheduleFormInput = z.infer<typeof openScheduleFormInputSchema>;
export type ExerciseDraftInput = z.infer<typeof exerciseDraftInputSchema>;
export type OpenPositionFormInput = z.infer<typeof openPositionFormInputSchema>;
export type OpenExerciseFormInput = z.infer<typeof openExerciseFormInputSchema>;
export type PublishDraftInput = z.infer<typeof publishDraftInputSchema>;
