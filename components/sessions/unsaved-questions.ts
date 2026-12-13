/**
 * The session page's unsaved personalized questions: the editor registers
 * how to save or discard them, so "Inizia la sessione" can ask first.
 */

export type QuestionsGuard = {
  dirty: boolean;
  save: () => Promise<boolean>;
  discard: () => void;
};

const guards = new Map<string, QuestionsGuard>();

export function setQuestionsGuard(sessionId: string, guard: QuestionsGuard | null) {
  if (guard) guards.set(sessionId, guard);
  else guards.delete(sessionId);
}

export const questionsGuard = (sessionId: string) => guards.get(sessionId);
