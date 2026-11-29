/**
 * Draft-preview widget models: a position draft and a quiz preview, each with
 * the confirmation a person gives in the widget. Compile-level adaptation.
 */

import { getPositionStatusPresentation } from "@/components/positions/position-status";
import type { PositionFormData, QuizDraftInput } from "@/lib/schemas";
import { getQuestionTypeLabel } from "@/lib/utils/quiz-form-utils";
import { links } from "../links";
import { toneOf } from "./build";
import type { DraftPreviewWidget } from "./types";

export const CONFIRM_TOOLS = {
  publish: "publish_draft",
  saveQuiz: "save_quiz",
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

export function quizPreviewWidget(
  input: QuizDraftInput,
  positionTitle: string,
  saved: { quizId: string } | null,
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
    draft: "quiz",
    eyebrow: saved ? "Test salvato" : "Anteprima test",
    title: input.title,
    status: saved
      ? { label: "Salvato", tone: "done" }
      : { label: "Non salvato", tone: "warning" },
    facts: [
      { label: "Posizione", value: positionTitle },
      { label: "Domande", value: String(input.questions.length) },
      {
        label: "Tempo",
        value: input.timeLimit ? `${input.timeLimit} minuti` : "Senza limite",
      },
    ],
    sections: [{ title: "Domande", items }],
    note: saved
      ? "Il test è salvato nella posizione."
      : "Il test non è ancora salvato.",
    confirm: saved
      ? null
      : {
          label: "Salva il test",
          tool: CONFIRM_TOOLS.saveQuiz,
          arguments: input as unknown as Record<string, unknown>,
        },
    url: saved ? links.quiz(saved.quizId) : null,
  };
}
