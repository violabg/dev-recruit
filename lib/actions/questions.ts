"use server";
import { requireUser } from "../auth-server";
import { removeQuestionFromExerciseSchema } from "../schemas";
import { toActor } from "../services/actor";
import {
  removeQuestionFromExercise,
  toggleQuestionFavorite,
} from "../services/questions";
import { uploadCodebaseArchiveToR2 } from "../services/r2-storage";
import {
  invalidateExerciseCache,
  invalidateQuestionCache,
} from "../utils/cache-utils";
import { runAction, UserError } from "./run-action";

/** Toggle favorite status of a question */
export async function toggleQuestionFavoriteAction(questionId: string) {
  return runAction("toggleQuestionFavoriteAction", async () => {
    await requireUser();
    if (!questionId) {
      throw new UserError("La domanda è obbligatoria");
    }
    const result = await toggleQuestionFavorite(questionId);
    invalidateQuestionCache({ questionId });
    return result;
  });
}

/**
 * Remove a question from an exercise: deleted when nothing else needs it,
 * otherwise only unlinked (see the questions service).
 */
export async function deleteQuestionFromExerciseAction(
  exerciseId: string,
  questionId: string,
) {
  return runAction("deleteQuestionFromExerciseAction", async () => {
    const user = await requireUser();
    const input = removeQuestionFromExerciseSchema.parse({
      exerciseId,
      questionId,
    });
    const result = await removeQuestionFromExercise(
      toActor(user),
      input.exerciseId,
      input.questionId,
    );
    if (result.wasDeleted) {
      invalidateQuestionCache({ questionId: input.questionId });
    }
    invalidateExerciseCache({ exerciseId: input.exerciseId });
    return result;
  });
}

/** Upload a validated ZIP codebase archive to R2 for a codebase question. */
export async function uploadCodebaseArchiveAction(formData: FormData) {
  return runAction("uploadCodebaseArchiveAction", async () => {
    await requireUser();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new UserError("Seleziona un archivio ZIP da caricare");
    }
    return uploadCodebaseArchiveToR2(file);
  });
}
