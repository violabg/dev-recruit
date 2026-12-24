/**
 * Questions
 *
 * Favorites and removal of a question from an exercise. A question is
 * deleted only when it is not a favorite and no other exercise links it (the
 * rule `syncExerciseQuestions` applies on save). Domain only: no Next.js
 * import.
 */

import { db } from "@/lib/db";
import { deleteUnreferencedCodebaseArchives } from "./codebase-archive";
import type { Actor } from "./actor";
import { findOrThrow } from "./find-or-throw";
import { assertExerciseEditor } from "./access";
import { UserError } from "./user-error";

const NOT_FOUND_MESSAGE = "Domanda non trovata";

const findQuestion = (id: string) =>
  findOrThrow(
    db.orm.public.Question.where({ id })
      .select("isFavorite", "archiveUrl")
      .first(),
    NOT_FOUND_MESSAGE,
  );

export async function toggleQuestionFavorite(questionId: string) {
  const existing = await findQuestion(questionId);
  const question = await findOrThrow(
    db.orm.public.Question.where({ id: questionId })
      .select("isFavorite")
      .updateFirst({ isFavorite: !existing.isFavorite }),
    NOT_FOUND_MESSAGE,
  );
  return { isFavorite: question.isFavorite };
}

/**
 * Removes a question from an exercise: the row itself when nothing else needs
 * it, otherwise only this exercise's link.
 */
export async function removeQuestionFromExercise(
  actor: Actor,
  exerciseId: string,
  questionId: string,
) {
  const exercise = await findOrThrow(
    db.orm.public.Exercise.where({ id: exerciseId })
      .select("positionId", "positionPhaseId")
      .first(),
    "Esercizio non trovato",
  );
  await assertExerciseEditor(db, actor, exercise);
  const question = await findQuestion(questionId);

  const links = await db.orm.public.ExerciseQuestion.where({ questionId })
    .select("exerciseId")
    .all();
  if (!links.some((link) => link.exerciseId === exerciseId)) {
    throw new UserError("La domanda non fa parte di questo esercizio");
  }
  const linkedElsewhere = links.length > 1;
  const canDelete = !question.isFavorite && !linkedElsewhere;

  if (canDelete) {
    // The cascade removes this exercise's link as well
    await db.orm.public.Question.where({ id: questionId }).deleteFirst();
    if (question.archiveUrl) {
      await deleteUnreferencedCodebaseArchives([question.archiveUrl]);
    }
  } else {
    await db.orm.public.ExerciseQuestion.where({
      exerciseId,
      questionId,
    }).deleteAndCount();
  }

  return {
    wasDeleted: canDelete,
    wasFavorite: question.isFavorite,
    wasLinkedElsewhere: linkedElsewhere,
  };
}
