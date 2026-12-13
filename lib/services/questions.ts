/**
 * Questions
 *
 * Favorites and removal of a question from an exercise. A question is
 * deleted only when it is not a favorite and no other exercise links it (the
 * rule `syncExerciseQuestions` applies on save). Domain only: no Next.js
 * import.
 */

import prisma from "@/lib/prisma";
import { deleteUnreferencedCodebaseArchives } from "./codebase-archive";
import type { Actor } from "./actor";
import { findOrThrow } from "./find-or-throw";
import { assertExerciseEditor } from "./access";

const NOT_FOUND_MESSAGE = "Domanda non trovata";

const findQuestion = (id: string) =>
  findOrThrow(
    prisma.question.findUnique({
      where: { id },
      select: { id: true, isFavorite: true, archiveUrl: true },
    }),
    NOT_FOUND_MESSAGE,
  );

export async function toggleQuestionFavorite(questionId: string) {
  const existing = await findQuestion(questionId);
  const question = await prisma.question.update({
    where: { id: questionId },
    data: { isFavorite: !existing.isFavorite },
  });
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
    prisma.exercise.findUnique({
      where: { id: exerciseId },
      select: { positionId: true, positionPhaseId: true },
    }),
    "Esercizio non trovato",
  );
  await assertExerciseEditor(prisma, actor, exercise);
  const question = await findQuestion(questionId);

  const links = await prisma.exerciseQuestion.findMany({
    where: { questionId },
    select: { exerciseId: true },
  });
  const linkedElsewhere = links.some((link) => link.exerciseId !== exerciseId);
  const canDelete = !question.isFavorite && !linkedElsewhere;

  if (canDelete) {
    // The cascade removes this exercise's link as well
    await prisma.question.delete({ where: { id: questionId } });
    if (question.archiveUrl) {
      await deleteUnreferencedCodebaseArchives([question.archiveUrl]);
    }
  } else {
    await prisma.exerciseQuestion.deleteMany({
      where: { exerciseId, questionId },
    });
  }

  return {
    wasDeleted: canDelete,
    wasFavorite: question.isFavorite,
    wasLinkedElsewhere: linkedElsewhere,
  };
}
