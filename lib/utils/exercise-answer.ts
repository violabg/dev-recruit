import type { FlexibleQuestion } from "../schemas";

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
