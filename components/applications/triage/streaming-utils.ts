import type { ResumeEvaluationResult } from "@/lib/schemas";

/** Unescape JSON string values */
function unescapeJsonString(value: string): string {
  return value.replace(/\\n/g, "\n").replace(/\\"/g, '"');
}

/** Extract array items from partial JSON using regex */
function extractArrayItems(content: string): string[] {
  return [...content.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((match) =>
    unescapeJsonString(match[1]),
  );
}

/** Parse partial JSON fields as they stream in */
export function parsePartialEvaluation(
  text: string,
): Partial<ResumeEvaluationResult> {
  const partial: Partial<ResumeEvaluationResult> = {};

  const evaluation = text.match(/"evaluation"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  if (evaluation) partial.evaluation = unescapeJsonString(evaluation[1]);

  const strengths = text.match(/"strengths"\s*:\s*\[([\s\S]*?)(?:\]|$)/);
  if (strengths) {
    const items = extractArrayItems(strengths[1]);
    if (items.length > 0) partial.strengths = items;
  }

  const weaknesses = text.match(/"weaknesses"\s*:\s*\[([\s\S]*?)(?:\]|$)/);
  if (weaknesses) {
    const items = extractArrayItems(weaknesses[1]);
    if (items.length > 0) partial.weaknesses = items;
  }

  const recommendation = text.match(/"recommendation"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  if (recommendation) {
    partial.recommendation = unescapeJsonString(recommendation[1]);
  }

  const fitScore = text.match(/"fitScore"\s*:\s*(\d+)/);
  if (fitScore) partial.fitScore = parseInt(fitScore[1], 10);

  return partial;
}
