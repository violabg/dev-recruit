/**
 * Draft tools (scope recruit:draft) and the confirmed write (recruit:write).
 *
 * Trust ladder: the model prepares a draft (a position in draft status, a
 * quiz preview); a person confirms it with the button of the draft-preview
 * widget, which calls an app-only tool hidden from the model. Every write
 * goes through the dashboard's service and schema. Nothing is sent to
 * candidates.
 */

import { getPositionById } from "@/lib/data/positions";
import { getPositionFieldOptions } from "@/lib/data/reference-data";
import {
  createPositionDraftInputSchema,
  openPositionFormInputSchema,
  openQuizFormInputSchema,
  publishDraftInputSchema,
  quizDraftInputSchema,
  type QuizDraftInput,
} from "@/lib/schemas";
import {
  createPosition,
  publishPositionDraft,
} from "@/lib/services/positions";
import { saveQuiz } from "@/lib/services/quizzes";
import { UserError } from "@/lib/services/user-error";
import { links } from "../links";
import { positionDraftWidget, quizPreviewWidget } from "../widgets/drafts";
import { positionFormWidget } from "../widgets/position-form";
import { quizFormWidget } from "../widgets/quiz-form";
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
        "Prossimi passi dalla dashboard: fasi del percorso e test della fase.",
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
// QUIZ
// ====================

async function positionTitle(positionId: string): Promise<string> {
  const position = await getPositionById(positionId);
  if (!position) throw new UserError("Posizione non trovata");
  return position.title;
}

export const openQuizFormTool = defineTool({
  name: "open_quiz_form",
  title: "Apri il modulo del test",
  description:
    "Apre nel riquadro i parametri di generazione di un test per una posizione (titolo, istruzioni, numero di domande, difficoltà, tipi di domande, limite di tempo; tutti facoltativi oltre a positionId), precompilati con quello che sai. La persona li controlla e preme \"Genera con l'assistente\": ti arriva la richiesta con i parametri, scrivi le domande e mostra l'anteprima con save_quiz_draft. Non crea nulla.",
  scope: "recruit:draft",
  group: "draft",
  inputSchema: openQuizFormInputSchema,
  widget: "quiz-form",
  readOnly: true,
  async handler(_actor, input) {
    const position = await getPositionById(input.positionId);
    if (!position) throw new UserError("Posizione non trovata");
    const widget = quizFormWidget(
      {
        id: position.id,
        title: position.title,
        experienceLevel: position.experienceLevel,
        skills: position.skills,
      },
      input,
    );
    return {
      text: lines(
        `Parametri del test per ${position.title} aperti nel riquadro: la persona li controlla e preme "Genera con l'assistente".`,
        "Non è stato creato nulla. Se il riquadro non è disponibile, concorda i parametri in chat e mostra l'anteprima con save_quiz_draft.",
        `Test della posizione: ${widget.url}`,
      ),
      structured: { widget },
      auditSummary: `position=${position.id} quiz_form`,
    };
  },
});

export const saveQuizDraftTool = defineTool({
  name: "save_quiz_draft",
  title: "Anteprima test",
  description:
    "Prepara un test per una posizione (titolo, tempo, domande nel formato dell'editor) e ne mostra l'anteprima senza salvarlo. Il salvataggio lo conferma una persona dal riquadro. Nessun candidato viene invitato.",
  scope: "recruit:draft",
  group: "draft",
  inputSchema: quizDraftInputSchema,
  widget: "draft-preview",
  readOnly: true,
  async handler(_actor, input) {
    const title = await positionTitle(input.positionId);
    return {
      text: lines(
        `Anteprima test (non salvato): ${input.title}`,
        `Posizione: ${title} · ${input.questions.length} domande`,
        ...input.questions.map((question, index) => `${index + 1}. ${question.question}`),
        CONFIRM_IN_WIDGET,
      ),
      structured: { widget: quizPreviewWidget(input, title, null) },
      auditSummary: `position=${input.positionId} questions=${input.questions.length} preview`,
    };
  },
});

export const saveQuizTool = defineTool({
  name: "save_quiz",
  title: "Salva test",
  description: "Salva il test dell'anteprima. Solo dal pulsante del riquadro.",
  scope: "recruit:draft",
  group: "draft",
  inputSchema: quizDraftInputSchema,
  widget: "draft-preview",
  appOnly: true,
  readOnly: false,
  async handler(actor, input: QuizDraftInput) {
    const title = await positionTitle(input.positionId);
    const { quizId, positionId } = await saveQuiz(actor, input);
    return {
      text: lines(
        `Test salvato: ${input.title} (${input.questions.length} domande) per ${title}.`,
        "Nessun candidato è stato invitato.",
        `Apri in dev-recruit: ${links.quiz(quizId)}`,
      ),
      structured: { quizId, widget: quizPreviewWidget(input, title, { quizId }) },
      invalidate: [{ kind: "quiz", quizId, positionId }],
      auditSummary: `quiz=${quizId} position=${positionId} questions=${input.questions.length} saved`,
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
    if (input.kind !== "position") {
      throw new UserError("Tipo di bozza non più disponibile");
    }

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
  openQuizFormTool,
  saveQuizDraftTool,
  saveQuizTool,
];

export const writeTools = [publishDraftTool];
