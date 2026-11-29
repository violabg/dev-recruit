"use server";
import { requireUser } from "../auth-server";
import prisma from "../prisma";
import { removeQuestionFromExerciseSchema } from "../schemas";
import {
  invalidateQuestionCache,
  invalidateExerciseCache,
} from "../utils/cache-utils";
import type { ActionResult } from "../utils/action-result";
import { runAction, UserError } from "./run-action";

/**
 * Toggle favorite status of a question
 */
export async function toggleQuestionFavoriteAction(questionId: string) {
  return runAction("toggleQuestionFavoriteAction", async () => {
    await requireUser();

    if (!questionId) {
      throw new UserError("La domanda è obbligatoria");
    }

    // Get current favorite status
    const existing = await prisma.question.findUnique({
      where: { id: questionId },
      select: { id: true, isFavorite: true },
    });

    if (!existing) {
      throw new UserError("Domanda non trovata");
    }

    const question = await prisma.question.update({
      where: { id: questionId },
      data: {
        isFavorite: !existing.isFavorite,
      },
    });

    // Invalidate cache
    invalidateQuestionCache({ questionId });

    return { isFavorite: question.isFavorite };
  });
}

/**
 * Delete a question from an exercise.
 * The Question row is deleted only when the question is not a favorite and no
 * other exercise links it (the same rule the exercise save applies): otherwise only
 * this exercise's link is removed and the question stays available.
 */
export async function deleteQuestionFromExerciseAction(
  exerciseId: string,
  questionId: string,
): Promise<
  ActionResult<{
    wasDeleted: boolean;
    wasFavorite: boolean;
    wasLinkedElsewhere: boolean;
  }>
> {
  return runAction("deleteQuestionFromExerciseAction", async () => {
    await requireUser();

    const validatedInput = removeQuestionFromExerciseSchema.parse({
      exerciseId,
      questionId,
    });

    const question = await prisma.question.findUnique({
      where: { id: validatedInput.questionId },
      select: { id: true, isFavorite: true },
    });

    if (!question) {
      throw new UserError("Domanda non trovata");
    }

    const links = await prisma.exerciseQuestion.findMany({
      where: { questionId: validatedInput.questionId },
      select: { exerciseId: true },
    });
    const linkedElsewhere = links.some(
      (link) => link.exerciseId !== validatedInput.exerciseId,
    );
    const canDelete = !question.isFavorite && !linkedElsewhere;

    if (canDelete) {
      // The cascade removes this exercise's link as well
      await prisma.question.delete({
        where: { id: validatedInput.questionId },
      });
      invalidateQuestionCache({ questionId: validatedInput.questionId });
    } else {
      // A favorite or shared question only loses this exercise's link
      await prisma.exerciseQuestion.deleteMany({
        where: {
          exerciseId: validatedInput.exerciseId,
          questionId: validatedInput.questionId,
        },
      });
    }

    invalidateExerciseCache({ exerciseId: validatedInput.exerciseId });

    return {
      wasDeleted: canDelete,
      wasFavorite: question.isFavorite,
      wasLinkedElsewhere: linkedElsewhere,
    };
  });
}
