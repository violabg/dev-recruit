import type { Prisma } from "../prisma/client";
import type { FlexibleQuestion } from "../schemas";
import {
  orderCodebaseQuestionsLast,
  prepareQuestionForCreate,
  prepareQuestionForUpdate,
} from "../utils/question-utils";

/**
 * Make `questions` the complete, ordered question set of an exercise.
 *
 * The single place that writes the ExerciseQuestion join table:
 * - non-codebase questions are stored first and any codebase question last;
 * - a question with a `dbId` that still exists is updated in place and linked;
 * - any other question is created and linked;
 * - questions previously linked to this exercise and no longer in the set are
 *   deleted, unless they are favorites or still used by another exercise.
 *
 * Returns any codebase `archiveUrl`s removed or replaced during the sync so
 * callers can clean up unreferenced objects in R2 after the transaction commits.
 * Must run inside a transaction so a failure leaves the exercise untouched.
 */
export async function syncExerciseQuestions(
  tx: Prisma.TransactionClient,
  exerciseId: string,
  questions: FlexibleQuestion[],
  userId: string,
): Promise<{ candidateArchiveUrls: string[] }> {
  const orderedQuestions = orderCodebaseQuestionsLast(questions);
  const candidateArchiveUrls: string[] = [];

  const previousLinks = await tx.exerciseQuestion.findMany({
    where: { exerciseId },
    select: {
      questionId: true,
      question: { select: { archiveUrl: true } },
    },
  });

  if (previousLinks.length > 0) {
    await tx.exerciseQuestion.deleteMany({ where: { exerciseId } });

    const keptIds = new Set(
      orderedQuestions.map((q) => q.dbId).filter(Boolean),
    );
    const droppedLinks = previousLinks.filter(
      (link) => !keptIds.has(link.questionId),
    );
    const droppedIds = droppedLinks.map((link) => link.questionId);

    for (const link of droppedLinks) {
      if (link.question.archiveUrl) {
        candidateArchiveUrls.push(link.question.archiveUrl);
      }
    }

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

  for (const [order, question] of orderedQuestions.entries()) {
    const existing = question.dbId
      ? await tx.question.findUnique({
          where: { id: question.dbId },
          select: { id: true, archiveUrl: true },
        })
      : null;

    let questionId: string;
    if (existing) {
      const nextData = prepareQuestionForUpdate(question);
      if (
        existing.archiveUrl &&
        existing.archiveUrl !== nextData.archiveUrl
      ) {
        candidateArchiveUrls.push(existing.archiveUrl);
      }
      await tx.question.update({
        where: { id: existing.id },
        data: nextData,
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

  return { candidateArchiveUrls };
}
