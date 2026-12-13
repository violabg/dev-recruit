/**
 * Exercise points of each interviewer: stored in the interviewer's own
 * feedback, editable until it is sent. A multiple-choice answer always gets
 * its points from the right answer; the 0-100 total exists only when every
 * answered question has points.
 */
import { answerToText } from "../utils/exercise-answer";
import { resolveMultipleChoiceAnswer } from "../utils/question-utils";
import { assertConductor } from "./access";
import type { Actor } from "./actor";
import type { ApplicationRef, DbClient } from "./applications";
import { computeExerciseScore, QUESTION_MAX_SCORE } from "./exercise-attempt-evaluation";
import { findOrThrow } from "./find-or-throw";
import { loadSession, requireSessionInterviewer } from "./sessions";
import { UserError } from "./user-error";

/** Points of one answer, 0-10, with what the scorer noted */
export type AnswerScore = { score: number; strengths: string[]; weaknesses: string[] };

export const SCORES_NOT_OPEN_MESSAGE = "I punti si registrano dopo l’inizio della sessione";
export const SCORES_SENT_MESSAGE = "Hai già inviato il riscontro: i tuoi punti non cambiano più";
export const NO_EXERCISE_MESSAGE = "Questa sessione non ha un esercizio da valutare";
export const EXERCISE_NOT_DELIVERED_MESSAGE = "Attendi la consegna dell’esercizio.";
export const INVALID_SCORED_QUESTION_MESSAGE = "La valutazione contiene domande non valide";
export const INVALID_CHOICE_MESSAGE = "Risposta a scelta multipla non valida";

/** Saves the actor's own points of the session's exercise in their feedback */
export async function saveExerciseScores(
  db: DbClient,
  actor: Actor,
  input: { sessionId: string; scores: Record<string, AnswerScore> },
): Promise<ApplicationRef & { sessionId: string; applicationPhaseId: string }> {
  const session = await loadSession(db, input.sessionId);
  await assertConductor(db, actor, session);
  await requireSessionInterviewer(db, session.id, actor.userId);

  const feedback = await findOrThrow(
    db.sessionFeedback.findUnique({
      where: { sessionId_interviewerId: { sessionId: session.id, interviewerId: actor.userId } },
      select: { id: true, status: true },
    }),
    SCORES_NOT_OPEN_MESSAGE,
  );
  if (feedback.status === "submitted") throw new UserError(SCORES_SENT_MESSAGE);

  const attempt = await findOrThrow(
    db.exerciseAttempt.findUnique({
      where: { phaseSessionId: session.id },
      select: {
        status: true,
        answers: true,
        exercise: {
          select: {
            exerciseQuestions: {
              select: { question: { select: { id: true, type: true, options: true, correctAnswer: true } } },
            },
          },
        },
      },
    }),
    NO_EXERCISE_MESSAGE,
  );
  if (attempt.status !== "completed") throw new UserError(EXERCISE_NOT_DELIVERED_MESSAGE);

  const answers = (attempt.answers as Record<string, unknown> | null) ?? {};
  const answered = attempt.exercise.exerciseQuestions
    .map(({ question }) => question)
    .filter((q) => q.type !== "codebase" && answerToText(q, answers[q.id]) !== null);
  const ids = new Set(answered.map((q) => q.id));
  if (Object.keys(input.scores).some((id) => !ids.has(id))) {
    throw new UserError(INVALID_SCORED_QUESTION_MESSAGE);
  }

  const scores = { ...input.scores };
  for (const q of answered) {
    if (q.type !== "multiple_choice") continue;
    const correct = resolveMultipleChoiceAnswer(q, answers[q.id])?.isCorrect;
    if (correct == null) throw new UserError(INVALID_CHOICE_MESSAGE);
    scores[q.id] = { score: correct ? QUESTION_MAX_SCORE : 0, strengths: [], weaknesses: [] };
  }
  const complete = answered.every((q) => q.id in scores);

  await db.sessionFeedback.update({
    where: { id: feedback.id },
    data: {
      exerciseScores: scores,
      exerciseScore: complete && answered.length > 0 ? computeExerciseScore(Object.values(scores)) : null,
    },
  });

  return {
    applicationId: session.applicationId,
    candidateId: session.candidateId,
    positionId: session.positionId,
    sessionId: session.id,
    applicationPhaseId: session.applicationPhaseId,
  };
}
