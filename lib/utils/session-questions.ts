/**
 * Session questions
 *
 * How an AI proposal of personalized questions joins the questions a session
 * already has: the interviewer picks and edits the proposals in a preview;
 * adding keeps every existing question and appends the picked ones that are
 * not already there; replacing everything is a separate, explicit choice.
 * Two questions are the same when their words are, ignoring letter case,
 * accents, punctuation and spacing. Client-safe: no server import.
 */

export type SessionQuestion = {
  text: string;
  origin: "cv" | "resume_gap" | "manual" | "live";
  sourceRef?: string;
};

/** The words of a question, as compared for duplicates */
export const questionKey = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Whether the question is already among the others */
export const isDuplicateQuestion = (text: string, others: readonly SessionQuestion[]) => {
  const key = questionKey(text);
  return others.some((other) => questionKey(other.text) === key);
};

/**
 * The questions after the interviewer confirms the preview: with "add" the
 * existing ones, unchanged and in order, then each picked proposal that has
 * words and is not a duplicate of a question before it; with "replace" only
 * the picked proposals, without duplicates.
 */
export function mergeProposal(
  existing: readonly SessionQuestion[],
  picked: readonly SessionQuestion[],
  mode: "add" | "replace",
): SessionQuestion[] {
  const result = mode === "add" ? [...existing] : [];
  for (const question of picked) {
    const text = question.text.trim();
    if (questionKey(text) && !isDuplicateQuestion(text, result)) {
      result.push({ ...question, text });
    }
  }
  return result;
}
