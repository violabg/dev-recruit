/**
 * The scoring of a session's exercise, in each interviewer's own feedback:
 * the points they give and, beside them, the AI's proposals. Both are open
 * from the delivery of the exercise until the feedback is sent. A
 * multiple-choice answer always gets its points from the right answer; a
 * proposal fills the points only where none is given; the 0-100 total exists
 * only when every answered question has points.
 */
import type { Models } from "@/lib/db-types";
import {
  answerPointsSchema,
  answerProposalsSchema,
  type AnswerPoints,
  type AnswerProposals,
  type EvaluationResult,
} from "../schemas/evaluation";
import { answerToText } from "../utils/exercise-answer";
import { resolveMultipleChoiceAnswer } from "../utils/question-utils";
import { assertConductor } from "./access";
import type { Actor } from "./actor";
import type { ApplicationRef, DbClient } from "./applications";
import { findOrThrow } from "./find-or-throw";
import { loadSession, requireSessionInterviewer, type SessionWithContext } from "./sessions";
import { UserError } from "./user-error";

/** Maximum score of a single question */
export const QUESTION_MAX_SCORE = 10;

export const SCORES_NOT_OPEN_MESSAGE = "I punti si registrano dopo l’inizio della sessione";
export const SCORES_SENT_MESSAGE = "Hai già inviato il riscontro: i tuoi punti non cambiano più";
export const NO_EXERCISE_MESSAGE = "Questa sessione non ha un esercizio da valutare";
export const EXERCISE_NOT_DELIVERED_MESSAGE = "Attendi la consegna dell’esercizio.";
export const INVALID_SCORED_QUESTION_MESSAGE = "La valutazione contiene domande non valide";
export const INVALID_CHOICE_MESSAGE = "Risposta a scelta multipla non valida";

/**
 * Exercise score as a 0-100 percentage of the points available on the
 * evaluated questions.
 */
export function computeExerciseScore(points: { score: number }[]): number {
  if (points.length === 0) return 0;
  const total = points.reduce((sum, item) => sum + item.score, 0);
  return Math.round((total / (points.length * QUESTION_MAX_SCORE)) * 100);
}

/** An answered question that takes points; `choice` is null when a choice cannot be judged */
type ScoredAnswer = { id: string } & (
  | { type: "multiple_choice"; choice: number | null }
  | { type: Exclude<Models.public_Question["type"], "multiple_choice" | "codebase"> }
);

/** The actor's own scoring of a session's exercise, while it is open */
export type OpenScoring = { session: SessionWithContext; feedbackId: string; answers: ScoredAnswer[] };

/** Opens the actor's own scoring, or refuses: off the panel, before the session, once sent, before the delivery */
export async function openScoring(db: DbClient, actor: Actor, sessionId: string): Promise<OpenScoring> {
  const session = await loadSession(db, sessionId);
  await assertConductor(db, actor, session);
  await requireSessionInterviewer(db, session.id, actor.userId);

  const feedback = await findOrThrow(
    db.orm.public.SessionFeedback.where({ sessionId: session.id, interviewerId: actor.userId })
      .select("id", "status")
      .first(),
    SCORES_NOT_OPEN_MESSAGE,
  );
  if (feedback.status === "submitted") throw new UserError(SCORES_SENT_MESSAGE);

  const attempt = await findOrThrow(
    db.orm.public.ExerciseAttempt.where({ phaseSessionId: session.id })
      .select("status", "answers")
      .include("exercise", (exercise) =>
        exercise
          .select("id")
          .include("exerciseQuestions", (links) =>
            links.select("id").include("question", (q) => q.select("id", "type", "options", "correctAnswer")),
          ),
      )
      .first(),
    NO_EXERCISE_MESSAGE,
  );
  if (attempt.status !== "completed") throw new UserError(EXERCISE_NOT_DELIVERED_MESSAGE);

  const given = (attempt.answers as Record<string, unknown> | null) ?? {};
  const answers = attempt.exercise.exerciseQuestions.flatMap(({ question }): ScoredAnswer[] => {
    const { id, type } = question;
    if (type === "codebase" || answerToText(question, given[id]) === null) return [];
    if (type !== "multiple_choice") return [{ id, type }];
    const correct = resolveMultipleChoiceAnswer(question, given[id])?.isCorrect ?? null;
    return [{ id, type, choice: correct === null ? null : correct ? QUESTION_MAX_SCORE : 0 }];
  });
  return { session, feedbackId: feedback.id, answers };
}

/**
 * Changes the scoring of an open feedback. The first write locks the row
 * until the transaction ends, so proposals that arrive together and the
 * sending of the feedback follow one another; a sent feedback is refused.
 */
async function changeScoring(
  tx: DbClient,
  { feedbackId, answers }: OpenScoring,
  change: (stored: { points: AnswerPoints; proposals: AnswerProposals }) => { points: AnswerPoints; proposals: AnswerProposals },
): Promise<void> {
  const draft = tx.orm.public.SessionFeedback.where({ id: feedbackId, status: "draft" });
  if ((await draft.updateAndCount({ status: "draft" })) === 0) throw new UserError(SCORES_SENT_MESSAGE);

  const row = await draft.select("exerciseScores", "exerciseProposals").firstOrThrow();
  const { points, proposals } = change({
    points: answerPointsSchema.safeParse(row.exerciseScores).data ?? {},
    proposals: answerProposalsSchema.safeParse(row.exerciseProposals).data ?? {},
  });

  const scores: AnswerPoints = {};
  for (const answer of answers) {
    const score = answer.type === "multiple_choice" ? answer.choice : (points[answer.id] ?? proposals[answer.id])?.score;
    if (score != null) scores[answer.id] = { score };
  }
  const values = Object.values(scores);
  await draft.updateFirst({
    exerciseScores: scores,
    exerciseScore: values.length > 0 && values.length === answers.length ? computeExerciseScore(values) : null,
    ...(Object.keys(proposals).length > 0 && { exerciseProposals: proposals }),
  });
}

/** Saves the actor's own points of the session's exercise in their feedback */
export async function saveExerciseScores(
  tx: DbClient,
  actor: Actor,
  input: { sessionId: string; scores: AnswerPoints },
): Promise<ApplicationRef & { sessionId: string; applicationPhaseId: string }> {
  const scoring = await openScoring(tx, actor, input.sessionId);
  const { session, answers } = scoring;

  const ids = new Set(answers.map((answer) => answer.id));
  if (Object.keys(input.scores).some((id) => !ids.has(id))) {
    throw new UserError(INVALID_SCORED_QUESTION_MESSAGE);
  }
  if (answers.some((answer) => answer.type === "multiple_choice" && answer.choice === null)) {
    throw new UserError(INVALID_CHOICE_MESSAGE);
  }

  await changeScoring(tx, scoring, ({ proposals }) => ({ points: input.scores, proposals }));

  return {
    applicationId: session.applicationId,
    candidateId: session.candidateId,
    positionId: session.positionId,
    sessionId: session.id,
    applicationPhaseId: session.applicationPhaseId,
  };
}

/** Keeps the AI's proposal for one answer beside the actor's points */
export async function saveProposal(
  tx: DbClient,
  scoring: OpenScoring,
  questionId: string,
  proposal: EvaluationResult,
): Promise<void> {
  await changeScoring(tx, scoring, ({ points, proposals }) => ({
    points,
    proposals: { ...proposals, [questionId]: proposal },
  }));
}
