/**
 * Request the exercise form widget sends to the assistant: the generation
 * parameters a person chose, and the tool that shows the preview. No
 * imports: the browser bundle draws it.
 */

import type { ExerciseFormWidget } from "./types";

const DIFFICULTY = ["molto facile", "facile", "media", "difficile", "molto difficile"];

const QUESTION_TYPES = [
  ["includeMultipleChoice", "risposta multipla (multiple_choice)"],
  ["includeOpenQuestions", "domande aperte (open_question)"],
  ["includeCodeSnippets", "snippet di codice (code_snippet)"],
  ["includeBehavioralScenarios", "scenari comportamentali (behavioral_scenario)"],
] as const;

export type ExerciseRequestValues = ExerciseFormWidget["prefill"];

/** Question types chosen, in the order of the form */
export const chosenQuestionTypes = (values: ExerciseRequestValues) =>
  QUESTION_TYPES.filter(([key]) => values[key]).map(([, label]) => label);

export function exerciseRequest(
  position: ExerciseFormWidget["position"],
  phase: ExerciseFormWidget["phase"],
  values: ExerciseRequestValues,
  previewTool: string,
): string {
  const instructions = values.instructions.trim();
  return [
    `Genera un esercizio per la fase "${phase.name}" (${phase.type}, positionPhaseId ${phase.id}) della posizione "${position.title}" (${position.experienceLevel}) con questi parametri:`,
    `- titolo: "${values.exerciseTitle.trim()}"`,
    `- ${values.questionCount} domande, difficoltà ${values.difficulty}/5 (${DIFFICULTY[values.difficulty - 1] ?? "media"})`,
    `- tipi di domande: ${chosenQuestionTypes(values).join(", ")}`,
    values.enableTimeLimit
      ? `- limite di tempo: ${values.timeLimit} minuti`
      : "- nessun limite di tempo",
    instructions && `- istruzioni: ${instructions}`,
    `Basa le domande sulle competenze della posizione${position.skills.length ? ` (${position.skills.join(", ")})` : ""} e sulla checklist della fase (get_phase_preparation).`,
    `Poi mostrami l'anteprima con ${previewTool} (timeLimit ${values.enableTimeLimit ? values.timeLimit : "null"}): la salvo io dal riquadro.`,
  ]
    .filter(Boolean)
    .join("\n");
}
