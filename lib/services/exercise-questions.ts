import type { DbTransaction } from "@/lib/db";
import { countRows } from "@/lib/db-query";
import { isDeepStrictEqual } from "node:util";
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
 * - a question with a `dbId` that still exists is linked: updated in place,
 *   or, when another exercise also uses it and the content changed, copied
 *   into a new question so the other exercises keep theirs;
 * - any other question is created and linked;
 * - questions previously linked to this exercise and no longer in the set are
 *   deleted, unless they are favorites or still used by another exercise.
 *
 * Returns any codebase `archiveUrl`s removed or replaced during the sync so
 * callers can clean up unreferenced objects in R2 after the transaction commits.
 * Must run inside a transaction so a failure leaves the exercise untouched.
 */
export async function syncExerciseQuestions(
  tx: DbTransaction,
  exerciseId: string,
  questions: FlexibleQuestion[],
  userId: string,
): Promise<{ candidateArchiveUrls: string[] }> {
  const orderedQuestions = orderCodebaseQuestionsLast(questions);
  const candidateArchiveUrls: string[] = [];

  const previousLinks = await tx.orm.public.ExerciseQuestion.where({
    exerciseId,
  })
    .select("questionId")
    .include("question", (q) => q.select("archiveUrl"))
    .all();

  const keptIds = new Set(orderedQuestions.map((q) => q.dbId).filter(Boolean));
  const droppedLinks = previousLinks.filter(
    (link) => !keptIds.has(link.questionId),
  );
  for (const link of droppedLinks) {
    if (link.question.archiveUrl) {
      candidateArchiveUrls.push(link.question.archiveUrl);
    }
  }

  await tx.orm.public.ExerciseQuestion.where({ exerciseId }).deleteAndCount();
  await tx.orm.public.Question.where({ isFavorite: false })
    .where((q) => q.id.in(droppedLinks.map((link) => link.questionId)))
    .where((q) => q.exerciseQuestions.none())
    .deleteAndCount();

  for (const [order, question] of orderedQuestions.entries()) {
    const existing = question.dbId
      ? await tx.orm.public.Question.where({ id: question.dbId }).first()
      : null;
    const nextData = prepareQuestionForUpdate(question);
    const copy =
      existing !== null &&
      (await countRows(
        tx.orm.public.ExerciseQuestion.where({ questionId: existing.id }),
      )) > 0 &&
      Object.entries(nextData).some(
        ([key, value]) =>
          value !== undefined &&
          !isDeepStrictEqual(existing[key as keyof typeof existing] ?? null, value ?? null),
      );

    let questionId: string;
    if (existing && !copy) {
      if (
        existing.archiveUrl &&
        existing.archiveUrl !== nextData.archiveUrl
      ) {
        candidateArchiveUrls.push(existing.archiveUrl);
      }
      await tx.orm.public.Question.where({ id: existing.id }).updateFirst(
        nextData,
      );
      questionId = existing.id;
    } else {
      const created = await tx.orm.public.Question.select("id").create({
        ...prepareQuestionForCreate(question, userId),
        ...(copy ? { isFavorite: false } : {}),
      });
      questionId = created.id;
    }

    await tx.orm.public.ExerciseQuestion.create({
      exerciseId,
      questionId,
      order,
    });
  }

  return { candidateArchiveUrls };
}
