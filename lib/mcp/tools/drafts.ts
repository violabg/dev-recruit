/**
 * Draft tools (scope recruit:draft) and the confirmed writes.
 *
 * Trust ladder: the model prepares a draft (a position in draft status, a
 * exercise preview, a phase preparation proposal, the personalized questions of
 * a session, a prefilled scheduling form); a person confirms it with the
 * button of the widget, which calls an app-only tool hidden from the model.
 * Every write goes through the dashboard's service and schema. Nothing is
 * sent to candidates and no email is sent.
 */

import { getPhasePreparation } from "@/lib/data/phase-preparations";
import { getPositionById } from "@/lib/data/positions";
import { getPositionFieldOptions } from "@/lib/data/reference-data";
import { getSchedulingData, getSessionPreparation } from "@/lib/data/sessions";
import { getSelectableUsers } from "@/lib/data/users";
import { PHASE_TYPE_LABEL } from "@/components/positions/phase-presentation";
import {
  createPositionDraftInputSchema,
  openPositionFormInputSchema,
  openExerciseFormInputSchema,
  openScheduleFormInputSchema,
  phasePreparationDraftInputSchema,
  phasePreparationFormSchema,
  publishDraftInputSchema,
  exerciseDraftInputSchema,
  saveSessionQuestionsSchema,
  scheduleSessionSchema,
  type PhasePreparationFormData,
  type ExerciseDraftInput,
} from "@/lib/schemas";
import { savePhasePreparation } from "@/lib/services/phase-preparations";
import {
  createPosition,
  publishPositionDraft,
} from "@/lib/services/positions";
import { saveExercise } from "@/lib/services/exercises";
import { saveSessionQuestions, scheduleSession } from "@/lib/services/sessions";
import { UserError } from "@/lib/services/user-error";
import { formatSessionDateTime } from "@/lib/utils/session-calendar";
import { links } from "../links";
import {
  positionDraftWidget,
  preparationPreviewWidget,
  exercisePreviewWidget,
  sessionQuestionsPreviewWidget,
} from "../widgets/drafts";
import { positionFormWidget } from "../widgets/position-form";
import { exerciseFormWidget } from "../widgets/exercise-form";
import { scheduleFormWidget } from "../widgets/schedule-form";
import type { InvalidationRequest } from "./types";
import { defineTool } from "./types";

const CONFIRM_IN_WIDGET = "Per confermare usa il pulsante nel riquadro.";

const lines = (...parts: (string | false | null | undefined)[]) =>
  parts.filter((part) => part !== false && part !== null && part !== undefined).join("\n");

// ====================
// POSITION
// ====================

export const createPositionDraftTool = defineTool({
  name: "create_position_draft",
  title: "Crea bozza di posizione",
  description:
    "Crea una posizione in bozza (titolo, livello, competenze, soft skill, contratto, descrizione). Non la pubblica: la pubblicazione la conferma una persona dal riquadro o dalla dashboard.",
  scope: "recruit:draft",
  group: "draft",
  inputSchema: createPositionDraftInputSchema,
  widget: "draft-preview",
  readOnly: false,
  async handler(actor, input) {
    const { positionId } = await createPosition(actor, input);
    return {
      text: lines(
        `Bozza di posizione creata: ${input.title}`,
        `Livello: ${input.experienceLevel} · Competenze: ${input.skills.join(", ")}`,
        "Prossimi passi dalla dashboard: tipo di ingaggio, fasi del percorso e la loro preparazione.",
        "Per pubblicarla usa il pulsante nel riquadro, o \"Pubblica\" nella pagina della posizione.",
        `Apri in dev-recruit: ${links.position(positionId)}`,
      ),
      structured: {
        positionId,
        widget: positionDraftWidget(positionId, input, "draft"),
      },
      invalidate: [{ kind: "position", positionId }],
      auditSummary: `position=${positionId} created=draft`,
    };
  },
});

export const openPositionFormTool = defineTool({
  name: "open_position_form",
  title: "Apri il modulo della posizione",
  description:
    "Apre nel riquadro il modulo di una nuova posizione, precompilato con quello che sai già (titolo, livello, competenze, soft skill, contratto, descrizione; tutti facoltativi). La persona completa i campi e salva la bozza dal riquadro. Non crea nulla: usalo nei client con i riquadri al posto di create_position_draft.",
  scope: "recruit:draft",
  group: "draft",
  inputSchema: openPositionFormInputSchema,
  widget: "position-form",
  readOnly: true,
  async handler(_actor, input) {
    const widget = positionFormWidget(await getPositionFieldOptions(), input);
    const filled = Object.values(widget.prefill).filter((value) =>
      Array.isArray(value) ? value.length > 0 : value !== "",
    ).length;
    return {
      text: lines(
        "Modulo della nuova posizione aperto nel riquadro: la persona completa i campi e preme \"Salva bozza\".",
        "Non è stato creato nulla. Se il riquadro non è disponibile, raccogli i campi in chat e usa create_position_draft.",
        `Oppure crea la posizione dalla dashboard: ${widget.url}`,
      ),
      structured: { widget },
      auditSummary: `position_form prefilled=${filled}`,
    };
  },
});

// ====================
// PHASE CONTEXT
// ====================

/** The phase, its position and its stored preparation */
async function loadPhase(positionPhaseId: string) {
  const preparation = await getPhasePreparation(positionPhaseId);
  if (!preparation) throw new UserError("Fase non trovata");
  const position = await getPositionById(preparation.positionId);
  if (!position) throw new UserError("Posizione non trovata");
  return { preparation, position };
}

const EXERCISE_EXISTS =
  "La fase ha già un esercizio: modificalo dalla dashboard, nella preparazione della fase.";

// ====================
// EXERCISE OF A PHASE
// ====================

export const openExerciseFormTool = defineTool({
  name: "open_exercise_form",
  title: "Apri il modulo dell'esercizio",
  description:
    "Apre nel riquadro i parametri di generazione dell'esercizio di una fase (titolo, istruzioni, numero di domande, difficoltà, tipi di domande, limite di tempo; tutti facoltativi oltre a positionPhaseId), precompilati con quello che sai. L'esercizio è facoltativo. La persona controlla i parametri e preme \"Genera con l'assistente\": ti arriva la richiesta, scrivi le domande e mostra l'anteprima con save_exercise_draft. Non crea nulla.",
  scope: "recruit:draft",
  group: "draft",
  inputSchema: openExerciseFormInputSchema,
  widget: "exercise-form",
  readOnly: true,
  async handler(_actor, input) {
    const { preparation, position } = await loadPhase(input.positionPhaseId);
    if (preparation.exercise) throw new UserError(EXERCISE_EXISTS);

    const widget = exerciseFormWidget(
      {
        id: position.id,
        title: position.title,
        experienceLevel: position.experienceLevel,
        skills: position.skills,
      },
      {
        id: preparation.positionPhaseId,
        name: preparation.phaseName,
        type: PHASE_TYPE_LABEL[preparation.phaseType],
      },
      input,
    );
    return {
      text: lines(
        `Parametri dell'esercizio della fase ${preparation.phaseName} (${position.title}) aperti nel riquadro: la persona li controlla e preme "Genera con l'assistente".`,
        "Non è stato creato nulla. Se il riquadro non è disponibile, concorda i parametri in chat e mostra l'anteprima con save_exercise_draft.",
        `Preparazione della fase: ${widget.url}`,
      ),
      structured: { widget },
      auditSummary: `phase=${preparation.positionPhaseId} exercise_form`,
    };
  },
});

export const saveExerciseDraftTool = defineTool({
  name: "save_exercise_draft",
  title: "Anteprima esercizio",
  description:
    "Prepara l'esercizio di una fase (titolo, tempo, domande nel formato dell'editor) e ne mostra l'anteprima senza salvarlo. Il salvataggio lo conferma una persona dal riquadro. L'esercizio si apre durante la sessione: nessun candidato viene invitato.",
  scope: "recruit:draft",
  group: "draft",
  inputSchema: exerciseDraftInputSchema,
  widget: "draft-preview",
  readOnly: true,
  async handler(_actor, input) {
    const { preparation, position } = await loadPhase(input.positionPhaseId);
    if (preparation.exercise) throw new UserError(EXERCISE_EXISTS);

    return {
      text: lines(
        `Anteprima esercizio (non salvato): ${input.title}`,
        `Fase: ${preparation.phaseName} · ${position.title} · ${input.questions.length} domande`,
        ...input.questions.map((question, index) => `${index + 1}. ${question.question}`),
        CONFIRM_IN_WIDGET,
      ),
      structured: {
        widget: exercisePreviewWidget(
          input,
          { positionTitle: position.title, phaseName: preparation.phaseName },
          null,
        ),
      },
      auditSummary: `phase=${input.positionPhaseId} questions=${input.questions.length} preview`,
    };
  },
});

export const saveExerciseTool = defineTool({
  name: "save_exercise",
  title: "Salva esercizio",
  description: "Salva l'esercizio dell'anteprima nella sua fase. Solo dal pulsante del riquadro.",
  scope: "recruit:draft",
  group: "draft",
  inputSchema: exerciseDraftInputSchema,
  widget: "draft-preview",
  appOnly: true,
  readOnly: false,
  async handler(actor, input: ExerciseDraftInput) {
    const { preparation, position } = await loadPhase(input.positionPhaseId);
    if (preparation.exercise) throw new UserError(EXERCISE_EXISTS);

    const { exerciseId, positionId } = await saveExercise(actor, input);
    return {
      text: lines(
        `Esercizio salvato: ${input.title} (${input.questions.length} domande) nella fase ${preparation.phaseName} di ${position.title}.`,
        "Nessun candidato è stato invitato: l'esercizio si apre durante la sessione.",
        `Apri in dev-recruit: ${links.exercise(exerciseId)}`,
      ),
      structured: {
        exerciseId,
        widget: exercisePreviewWidget(
          input,
          { positionTitle: position.title, phaseName: preparation.phaseName },
          { exerciseId },
        ),
      },
      invalidate: [
        { kind: "exercise", exerciseId, positionId },
        {
          kind: "phase_preparation",
          positionId,
          positionPhaseId: input.positionPhaseId,
        },
      ],
      auditSummary: `exercise=${exerciseId} phase=${input.positionPhaseId} questions=${input.questions.length} saved`,
    };
  },
});

// ====================
// PHASE PREPARATION
// ====================

/** Interviewer names of the ids, refusing a user who is not an interviewer */
async function interviewerNames(ids: readonly string[]): Promise<string[]> {
  const users = await getSelectableUsers();
  const byId = new Map(
    users
      .filter((user) => user.actor === "interviewer")
      .map((user) => [user.id, user.name]),
  );
  return ids.map((id) => {
    const name = byId.get(id);
    if (!name) throw new UserError("Intervistatore non valido");
    return name;
  });
}

export const proposePhasePreparationTool = defineTool({
  name: "propose_phase_preparation",
  title: "Proposta di preparazione della fase",
  description:
    "Mostra in anteprima la checklist e le domande che proponi per una fase della posizione, ed eventualmente gli intervistatori predefiniti. Non salva: il salvataggio lo conferma una persona dal riquadro e sostituisce la preparazione salvata. La preparazione vale per tutti i candidati della fase: scrivila solo dalla descrizione della posizione e dal tipo della fase, mai da un candidato.",
  scope: "recruit:draft",
  group: "draft",
  inputSchema: phasePreparationDraftInputSchema,
  widget: "draft-preview",
  readOnly: true,
  async handler(_actor, input) {
    const { preparation, position } = await loadPhase(input.positionPhaseId);

    // An item kept from the stored preparation keeps its origin
    const storedOrigin = new Map(
      preparation.items.map((item) => [`${item.kind}:${item.text.trim()}`, item.origin]),
    );
    const interviewerIds = [
      ...new Set(
        input.interviewerIds ??
          preparation.interviewers.map((person) => person.userId),
      ),
    ];
    const names = await interviewerNames(interviewerIds);

    const save: PhasePreparationFormData = phasePreparationFormSchema.parse({
      positionPhaseId: preparation.positionPhaseId,
      version: preparation.version,
      items: input.items.map((item) => ({
        kind: item.kind,
        text: item.text,
        origin: storedOrigin.get(`${item.kind}:${item.text.trim()}`) ?? "position",
      })),
      interviewerIds,
    });
    const url = links.phasePreparation(position.id, preparation.positionPhaseId);

    return {
      text: lines(
        `Proposta di preparazione (non salvata): ${preparation.phaseName} · ${position.title}`,
        ...save.items.map(
          (item, index) =>
            `${index + 1}. [${item.kind === "checklist" ? "checklist" : "domanda"}] ${item.text}`,
        ),
        `Intervistatori predefiniti: ${names.join(", ") || "nessuno"}`,
        "Salvare sostituisce la checklist e le domande della fase. " + CONFIRM_IN_WIDGET,
        `Senza riquadro, la preparazione si modifica dalla dashboard: ${url}`,
      ),
      structured: {
        widget: preparationPreviewWidget(
          save,
          {
            positionTitle: position.title,
            phaseName: preparation.phaseName,
            phaseType: preparation.phaseType,
            interviewerNames: names,
            url,
          },
          false,
        ),
      },
      auditSummary: `phase=${preparation.positionPhaseId} items=${save.items.length} interviewers=${interviewerIds.length} preview`,
    };
  },
});

export const savePhasePreparationTool = defineTool({
  name: "save_phase_preparation",
  title: "Salva preparazione della fase",
  description:
    "Salva la preparazione della fase mostrata in anteprima. Solo dal pulsante del riquadro.",
  scope: "recruit:draft",
  group: "draft",
  inputSchema: phasePreparationFormSchema,
  widget: "draft-preview",
  appOnly: true,
  readOnly: false,
  async handler(actor, input) {
    const { preparation, position } = await loadPhase(input.positionPhaseId);
    const names = await interviewerNames(input.interviewerIds);
    const { version, positionId } = await savePhasePreparation(actor, input);
    const url = links.phasePreparation(positionId, input.positionPhaseId);

    return {
      text: lines(
        `Preparazione salvata: ${preparation.phaseName} · ${position.title} (${input.items.length} voci).`,
        `Apri in dev-recruit: ${url}`,
      ),
      structured: {
        version,
        widget: preparationPreviewWidget(
          { ...input, version },
          {
            positionTitle: position.title,
            phaseName: preparation.phaseName,
            phaseType: preparation.phaseType,
            interviewerNames: names,
            url,
          },
          true,
        ),
      },
      invalidate: [
        { kind: "phase_preparation", positionId, positionPhaseId: input.positionPhaseId },
      ],
      auditSummary: `phase=${input.positionPhaseId} version=${version} items=${input.items.length} saved`,
    };
  },
});

// ====================
// SESSION SCHEDULING
// ====================

export const openScheduleFormTool = defineTool({
  name: "open_schedule_form",
  title: "Apri il modulo della sessione",
  description:
    "Apre nel riquadro il modulo di pianificazione della sessione di una fase della candidatura (data e ora, durata, link della riunione, intervistatori; tutti facoltativi oltre ad applicationPhaseId), precompilato con quello che sai e con gli intervistatori predefiniti della fase. La persona controlla i campi e preme \"Pianifica\". Non crea nulla e non invia email.",
  scope: "recruit:draft",
  group: "draft",
  inputSchema: openScheduleFormInputSchema,
  widget: "schedule-form",
  readOnly: true,
  async handler(_actor, input) {
    const data = await getSchedulingData(input.applicationPhaseId);
    if (!data) throw new UserError("Fase della candidatura non trovata");
    const widget = scheduleFormWidget(data, input);

    return {
      text: lines(
        widget.activeSessionUrl
          ? `La fase ${data.phaseName} di ${data.candidateName} ha già una sessione attiva: ${widget.activeSessionUrl}`
          : `Modulo della sessione ${data.phaseName} di ${data.candidateName} aperto nel riquadro: la persona controlla i campi e preme "Pianifica".`,
        widget.preparationUrl &&
          `La fase non è ancora preparata (non blocca la pianificazione): ${widget.preparationUrl}`,
        "Non è stato creato nulla e nessuna email viene inviata.",
        `Senza riquadro, pianifica dalla dashboard: ${widget.url}`,
      ),
      structured: { widget },
      auditSummary: `application_phase=${data.applicationPhaseId} schedule_form`,
    };
  },
});

export const scheduleSessionTool = defineTool({
  name: "schedule_session",
  title: "Pianifica sessione",
  description:
    "Pianifica la sessione del modulo. Solo dal pulsante del riquadro. Non invia email.",
  scope: "recruit:write",
  group: "write",
  inputSchema: scheduleSessionSchema,
  widget: "schedule-form",
  appOnly: true,
  readOnly: false,
  async handler(actor, input) {
    const result = await scheduleSession(actor, input);
    const url = links.session(result.sessionId);

    return {
      text: lines(
        `Sessione pianificata per ${formatSessionDateTime(input.scheduledAt)}. Nessuna email è stata inviata.`,
        `Apri la sessione: ${url}`,
      ),
      structured: { sessionId: result.sessionId, url },
      invalidate: sessionInvalidation(result),
      auditSummary: `session=${result.sessionId} application_phase=${result.applicationPhaseId} scheduled`,
    };
  },
});

/** The caches a session write expires: the session, the phase and the application */
function sessionInvalidation(result: {
  sessionId: string;
  applicationPhaseId: string;
  applicationId: string;
  candidateId: string;
  positionId: string;
}): InvalidationRequest[] {
  return [
    { kind: "session", ...result },
    {
      kind: "application_phase",
      applicationId: result.applicationId,
      candidateId: result.candidateId,
      positionId: result.positionId,
      applicationPhaseId: result.applicationPhaseId,
    },
    {
      kind: "candidate",
      candidateId: result.candidateId,
      positionId: result.positionId,
      applicationId: result.applicationId,
    },
  ];
}

// ====================
// PERSONALIZED SESSION QUESTIONS
// ====================

const QUESTIONS_LOCKED =
  "Le domande personalizzate si modificano solo prima della sessione";

async function loadScheduledSession(sessionId: string) {
  const session = await getSessionPreparation(sessionId);
  if (!session) throw new UserError("Sessione non trovata");
  if (session.status !== "scheduled") throw new UserError(QUESTIONS_LOCKED);
  return session;
}

export const proposeSessionQuestionsTool = defineTool({
  name: "propose_session_questions",
  title: "Proposta di domande personalizzate",
  description:
    "Mostra in anteprima le domande personalizzate di una sessione pianificata, dal CV del candidato (origin cv) e dalle sue lacune (origin resume_gap), oppure scritte dall'utente (origin manual); sourceRef indica il punto del CV. Mai dagli esercizi o dalle fasi precedenti. L'elenco sostituisce quello salvato: includi le domande da tenere. Non salva: lo conferma una persona dal riquadro.",
  scope: "recruit:draft",
  group: "draft",
  inputSchema: saveSessionQuestionsSchema,
  widget: "draft-preview",
  readOnly: true,
  async handler(_actor, input) {
    const session = await loadScheduledSession(input.sessionId);
    const candidateName = `${session.candidate.firstName} ${session.candidate.lastName}`.trim();
    const url = links.session(session.id);

    return {
      text: lines(
        `Domande personalizzate (non salvate): ${session.phase.name} · ${candidateName}`,
        ...input.questions.map((question, index) => `${index + 1}. ${question.text}`),
        "Salvare sostituisce le domande personalizzate della sessione. " + CONFIRM_IN_WIDGET,
        `Senza riquadro, le domande si modificano dalla pagina della sessione: ${url}`,
      ),
      structured: {
        widget: sessionQuestionsPreviewWidget(
          input,
          { candidateName, phaseName: session.phase.name, url },
          false,
        ),
      },
      auditSummary: `session=${session.id} questions=${input.questions.length} preview`,
    };
  },
});

export const saveSessionQuestionsTool = defineTool({
  name: "save_session_questions",
  title: "Salva domande personalizzate",
  description:
    "Salva le domande personalizzate dell'anteprima nella sessione. Solo dal pulsante del riquadro.",
  scope: "recruit:draft",
  group: "draft",
  inputSchema: saveSessionQuestionsSchema,
  widget: "draft-preview",
  appOnly: true,
  readOnly: false,
  async handler(actor, input) {
    const session = await loadScheduledSession(input.sessionId);
    const candidateName = `${session.candidate.firstName} ${session.candidate.lastName}`.trim();
    const result = await saveSessionQuestions(actor, input);
    const url = links.session(result.sessionId);

    return {
      text: lines(
        `Domande personalizzate salvate: ${input.questions.length} per la sessione ${session.phase.name} di ${candidateName}.`,
        `Apri la sessione: ${url}`,
      ),
      structured: {
        sessionId: result.sessionId,
        widget: sessionQuestionsPreviewWidget(
          input,
          { candidateName, phaseName: session.phase.name, url },
          true,
        ),
      },
      invalidate: sessionInvalidation(result),
      auditSummary: `session=${result.sessionId} questions=${input.questions.length} saved`,
    };
  },
});

// ====================
// CONFIRMED WRITE
// ====================

export const publishDraftTool = defineTool({
  name: "publish_draft",
  title: "Conferma bozza",
  description:
    "Apre una posizione in bozza. Solo dal pulsante del riquadro.",
  scope: "recruit:write",
  group: "write",
  inputSchema: publishDraftInputSchema,
  widget: "draft-preview",
  appOnly: true,
  readOnly: false,
  async handler(actor, input) {
    const { positionId } = await publishPositionDraft(actor, input.id);
    const position = await getPositionById(positionId);

    return {
      text: `Posizione pubblicata: ${position?.title ?? positionId}. Apri in dev-recruit: ${links.position(positionId)}`,
      structured: position
        ? {
            positionId,
            widget: positionDraftWidget(
              positionId,
              {
                title: position.title,
                description: position.description ?? undefined,
                experienceLevel: position.experienceLevel,
                skills: position.skills,
                softSkills: position.softSkills,
                contractType: position.contractType ?? undefined,
              },
              "open",
            ),
          }
        : { positionId },
      invalidate: [{ kind: "position", positionId }],
      auditSummary: `position=${positionId} published`,
    };
  },
});

export const draftTools = [
  openPositionFormTool,
  createPositionDraftTool,
  openExerciseFormTool,
  saveExerciseDraftTool,
  saveExerciseTool,
  proposePhasePreparationTool,
  savePhasePreparationTool,
  openScheduleFormTool,
  proposeSessionQuestionsTool,
  saveSessionQuestionsTool,
];

export const writeTools = [publishDraftTool, scheduleSessionTool];
