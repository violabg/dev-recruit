import type { Prisma } from "../prisma/client";
import type { FlexibleQuestion } from "../schemas";
import {
  prepareQuestionForCreate,
  prepareQuestionForUpdate,
} from "../utils/question-utils";

/**
 * Make `questions` the complete, ordered question set of an exercise.
 *
 * The single place that writes the ExerciseQuestion join table:
 * - a question with a `dbId` that still exists is updated in place and linked;
 * - any other question is created and linked;
 * - questions previously linked to this exercise and no longer in the set are
 *   deleted, unless they are favorites or still used by another exercise.
 *
 * Must run inside a transaction so a failure leaves the exercise untouched.
 */
export async function syncExerciseQuestions(
  tx: Prisma.TransactionClient,
  exerciseId: string,
  questions: FlexibleQuestion[],
  userId: string,
): Promise<void> {
  const previousLinks = await tx.exerciseQuestion.findMany({
    where: { exerciseId },
    select: { questionId: true },
  });

  if (previousLinks.length > 0) {
    await tx.exerciseQuestion.deleteMany({ where: { exerciseId } });

    const keptIds = new Set(questions.map((q) => q.dbId).filter(Boolean));
    const droppedIds = previousLinks
      .map((link) => link.questionId)
      .filter((id) => !keptIds.has(id));

    if (droppedIds.length > 0) {
      await tx.question.deleteMany({
        where: {
          id: { in: droppedIds },
          isFavorite: false,
          exerciseQuestions: { none: {} },
        },
      });
    }
  }

  for (const [order, question] of questions.entries()) {
    const existing = question.dbId
      ? await tx.question.findUnique({
          where: { id: question.dbId },
          select: { id: true },
        })
      : null;

    let questionId: string;
    if (existing) {
      await tx.question.update({
        where: { id: existing.id },
        data: prepareQuestionForUpdate(question),
      });
      questionId = existing.id;
    } else {
      const created = await tx.question.create({
        data: prepareQuestionForCreate(question, userId),
        select: { id: true },
      });
      questionId = created.id;
    }

    await tx.exerciseQuestion.create({
      data: {
        exerciseId,
        questionId,
        order,
      },
    });
  }
}
