import type { FlexibleQuestion } from "../schemas";
import { resolveMultipleChoiceAnswer } from "./question-utils";

/**
 * Turn a stored answer into the text handed to the evaluator.
 * Returns null when the question was not answered.
 *
 * - multiple_choice: the index of the selected option, as a string
 * - code_snippet: stored as `{ code }` (older answers may be plain strings)
 * - open_question / behavioral_scenario: plain text
 */
export function answerToText(
  question: Pick<FlexibleQuestion, "type">,
  rawAnswer: unknown,
): string | null {
  if (rawAnswer === undefined || rawAnswer === null || rawAnswer === "") {
    return null;
  }

  if (
    question.type === "code_snippet" &&
    typeof rawAnswer === "object" &&
    "code" in rawAnswer
  ) {
    const code = (rawAnswer as { code: unknown }).code;
    return code ? String(code) : null;
  }

  return String(rawAnswer);
}

/** An answered question as a person reads it */
export type ReadableAnswer = {
  id: string;
  question: string;
  answer: string;
  /** The language of an answer written as code, absent for any other */
  language?: string;
};

/** The language of a code answer; JavaScript, as in the candidate's editor, when the question names none */
export function answerLanguage(question: {
  type: FlexibleQuestion["type"];
  language?: string | null;
}): string | undefined {
  return question.type === "code_snippet"
    ? question.language || "javascript"
    : undefined;
}

/**
 * The answered questions of an exercise with the answer as text, a choice as
 * the option's own words. The codebase part has no answer in the app.
 */
export function readableAnswers(
  questions: readonly {
    id: string;
    type: FlexibleQuestion["type"];
    question: string;
    options?: readonly string[];
    language?: string | null;
  }[],
  stored: unknown,
): ReadableAnswer[] {
  const answers = (stored ?? {}) as Record<string, unknown>;
  return questions.flatMap((question) => {
    const text = answerToText(question, answers[question.id]);
    if (question.type === "codebase" || text === null) return [];
    const choice =
      question.type === "multiple_choice"
        ? resolveMultipleChoiceAnswer(question, text)
        : null;
    const language = answerLanguage(question);
    return [
      {
        id: question.id,
        question: question.question,
        answer: choice?.optionText ?? text,
        ...(language && { language }),
      },
    ];
  });
}
