/**
 * Draft-preview widget models: a position draft, an exercise preview, a phase
 * preparation proposal and a set of personalized session questions, each
 * with the confirmation a person gives in the widget.
 */

import { PHASE_TYPE_LABEL } from "@/components/positions/phase-presentation";
import { getPositionStatusPresentation } from "@/components/positions/position-status";
import { PREPARATION_ITEM_ORIGIN_LABEL } from "@/components/sessions/session-presentation";
import type { PhaseType } from "@/lib/prisma/client";
import type {
  PhasePreparationFormData,
  PositionFormData,
  ExerciseDraftInput,
  SaveSessionQuestionsInput,
} from "@/lib/schemas";
import { getQuestionTypeLabel } from "@/lib/utils/exercise-form-utils";
import { links } from "../links";
import { toneOf } from "./build";
import type { DraftPreviewWidget } from "./types";

export const CONFIRM_TOOLS = {
  publish: "publish_draft",
  saveExercise: "save_exercise",
  savePreparation: "save_phase_preparation",
  saveSessionQuestions: "save_session_questions",
} as const;

const MAX_PREVIEW_QUESTIONS = 20;

export function positionDraftWidget(
  positionId: string,
  position: PositionFormData,
  status: "draft" | "open",
): DraftPreviewWidget {
  const presentation = getPositionStatusPresentation(status);
  return {
    kind: "draft-preview",
    draft: "position",
    eyebrow: "Bozza di posizione",
    title: position.title,
    status: { label: presentation.label, tone: toneOf(presentation.badge) },
    facts: [
      { label: "Livello", value: position.experienceLevel },
      ...(position.contractType?.trim()
        ? [{ label: "Contratto", value: position.contractType.trim() }]
        : []),
    ],
    sections: [
      { title: "Competenze", items: position.skills },
      ...(position.softSkills?.length
        ? [{ title: "Soft skill", items: position.softSkills }]
        : []),
      ...(position.description?.trim()
        ? [{ title: "Descrizione", items: [position.description.trim()] }]
        : []),
    ],
    note:
      status === "draft"
        ? "La posizione è salvata in bozza."
        : "La posizione è aperta.",
    confirm:
      status === "draft"
        ? {
            label: "Pubblica la posizione",
            tool: CONFIRM_TOOLS.publish,
            arguments: { kind: "position", id: positionId },
          }
        : null,
    url: links.position(positionId),
  };
}

export function exercisePreviewWidget(
  input: ExerciseDraftInput,
  context: { positionTitle: string; phaseName: string },
  saved: { exerciseId: string } | null,
): DraftPreviewWidget {
  const shown = input.questions.slice(0, MAX_PREVIEW_QUESTIONS);
  const items = shown.map(
    (question, index) =>
      `${index + 1}. [${getQuestionTypeLabel(question.type)}] ${question.question}`,
  );
  if (input.questions.length > shown.length) {
    items.push(`e altre ${input.questions.length - shown.length} domande`);
  }

  return {
    kind: "draft-preview",
    draft: "exercise",
    eyebrow: saved ? "Esercizio salvato" : "Anteprima esercizio",
    title: input.title,
    status: saved
      ? { label: "Salvato", tone: "done" }
      : { label: "Non salvato", tone: "warning" },
    facts: [
      { label: "Posizione", value: context.positionTitle },
      { label: "Fase", value: context.phaseName },
      { label: "Domande", value: String(input.questions.length) },
      {
        label: "Tempo",
        value: input.timeLimit ? `${input.timeLimit} minuti` : "Senza limite",
      },
    ],
    sections: [{ title: "Domande", items }],
    note: saved
      ? "L'esercizio è salvato nella fase. Si apre durante la sessione: nessun candidato è stato invitato."
      : "L'esercizio non è ancora salvato.",
    confirm: saved
      ? null
      : {
          label: "Salva l'esercizio",
          tool: CONFIRM_TOOLS.saveExercise,
          arguments: input as unknown as Record<string, unknown>,
        },
    url: saved ? links.exercise(saved.exerciseId) : null,
  };
}

// ====================
// PHASE PREPARATION
// ====================

export interface PreparationPreviewContext {
  positionTitle: string;
  phaseName: string;
  phaseType: PhaseType;
  /** Names of the default interviewers the save keeps or sets */
  interviewerNames: string[];
  /** Preparation page of the phase */
  url: string;
}

/**
 * The proposed checklist and questions of a phase. The confirmation saves
 * them in place of the stored preparation, with the version read at preview
 * time: a change made meanwhile from the dashboard refuses the save.
 */
export function preparationPreviewWidget(
  save: PhasePreparationFormData,
  context: PreparationPreviewContext,
  saved: boolean,
): DraftPreviewWidget {
  const checklist = save.items.filter((item) => item.kind === "checklist");
  const questions = save.items.filter((item) => item.kind === "question");
  const label = (item: PhasePreparationFormData["items"][number]) =>
    `${item.text} (${PREPARATION_ITEM_ORIGIN_LABEL[item.origin]})`;

  return {
    kind: "draft-preview",
    draft: "preparation",
    eyebrow: saved ? "Preparazione salvata" : "Proposta di preparazione",
    title: `${context.phaseName} · ${context.positionTitle}`,
    status: saved
      ? { label: "Salvata", tone: "done" }
      : { label: "Non salvata", tone: "warning" },
    facts: [
      { label: "Tipo di fase", value: PHASE_TYPE_LABEL[context.phaseType] },
      { label: "Checklist", value: String(checklist.length) },
      { label: "Domande", value: String(questions.length) },
      {
        label: "Intervistatori",
        value: context.interviewerNames.length
          ? context.interviewerNames.join(", ")
          : "Nessuno",
      },
    ],
    sections: [
      ...(checklist.length ? [{ title: "Checklist", items: checklist.map(label) }] : []),
      ...(questions.length ? [{ title: "Domande", items: questions.map(label) }] : []),
    ],
    note: saved
      ? "La preparazione è salvata e vale per tutti i candidati della fase."
      : "Salvare sostituisce la checklist e le domande della fase. Vale per tutti i candidati della fase.",
    confirm: saved
      ? null
      : {
          label: "Salva la preparazione",
          tool: CONFIRM_TOOLS.savePreparation,
          arguments: save as unknown as Record<string, unknown>,
        },
    url: context.url,
  };
}

// ====================
// PERSONALIZED SESSION QUESTIONS
// ====================

export interface SessionQuestionsPreviewContext {
  candidateName: string;
  phaseName: string;
  /** Session page */
  url: string;
}

/**
 * The personalized questions of one session, from that candidate's CV and
 * its gaps. The confirmation replaces the saved ones; they stay editable
 * until the session starts.
 */
export function sessionQuestionsPreviewWidget(
  input: SaveSessionQuestionsInput,
  context: SessionQuestionsPreviewContext,
  saved: boolean,
): DraftPreviewWidget {
  return {
    kind: "draft-preview",
    draft: "session-questions",
    eyebrow: saved ? "Domande salvate" : "Domande personalizzate",
    title: `${context.phaseName} · ${context.candidateName}`,
    status: saved
      ? { label: "Salvate", tone: "done" }
      : { label: "Non salvate", tone: "warning" },
    facts: [{ label: "Domande", value: String(input.questions.length) }],
    sections: [
      {
        title: "Domande",
        items: input.questions.map(
          (question, index) =>
            `${index + 1}. ${question.text} (${PREPARATION_ITEM_ORIGIN_LABEL[question.origin]})`,
        ),
      },
    ],
    note: saved
      ? "Le domande sono salvate nella sessione."
      : "Salvare sostituisce le domande personalizzate della sessione.",
    confirm: saved
      ? null
      : {
          label: "Salva le domande",
          tool: CONFIRM_TOOLS.saveSessionQuestions,
          arguments: input as unknown as Record<string, unknown>,
        },
    url: context.url,
  };
}
