/**
 * Exercises
 *
 * The single save path of an exercise with its ordered questions, shared by the
 * dashboard and MCP. Domain logic only: no Next.js import and no cache call.
 * It throws UserError for expected failures; the callers invalidate the
 * cache.
 */

import prisma from "@/lib/prisma";
import { saveExerciseSchema, type SaveExerciseInput } from "@/lib/schemas";
import type { Actor } from "./actor";
import { deleteUnreferencedCodebaseArchives } from "./codebase-archive";
import { ExerciseErrorCode, ExerciseSystemError } from "./error-handler";
import { syncExerciseQuestions } from "./exercise-questions";
import { findOrThrow } from "./find-or-throw";
import { UserError } from "./user-error";
import {
  assertAdmin,
  assertExerciseEditor,
  assertPhasePreparer,
} from "./access";

/**
 * Create or update an exercise together with its ordered question set.
 * With `exerciseId` it updates that exercise, keeping its links; without it, it
 * creates the exercise of `positionPhaseId`, authored by the actor.
 */
export async function saveExercise(
  actor: Actor,
  input: SaveExerciseInput,
): Promise<{ exerciseId: string; positionId: string; created: boolean }> {

  const parsed = saveExerciseSchema.safeParse(input);
  if (!parsed.success) {
    throw new UserError(
      parsed.error.issues[0]?.message ?? "Dati dell'esercizio non validi",
    );
  }
  const { exerciseId, positionPhaseId, title, timeLimit } = parsed.data;

  if (exerciseId) {
    const exercise = await findOrThrow(
      prisma.exercise.findUnique({
        where: { id: exerciseId },
        select: { positionId: true, positionPhaseId: true },
      }),
      "Esercizio non trovato o accesso negato.",
    );
    await assertExerciseEditor(prisma, actor, exercise);

    const { candidateArchiveUrls } = await prisma.$transaction(async (tx) => {
      await tx.exercise.update({
        where: { id: exerciseId },
        data: { title, timeLimit },
      });
      return syncExerciseQuestions(
        tx,
        exerciseId,
        parsed.data.questions,
        actor.userId,
      );
    });

    await deleteUnreferencedCodebaseArchives(candidateArchiveUrls);

    return { exerciseId, positionId: exercise.positionId, created: false };
  }

  if (!positionPhaseId) {
    throw new UserError("La fase è obbligatoria per creare un esercizio");
  }

  const phase = await findOrThrow(
    prisma.positionPhase.findUnique({
      where: { id: positionPhaseId },
      select: { id: true, positionId: true },
    }),
    "Fase non trovata",
  );
  await assertPhasePreparer(prisma, actor, phase.id);

  const existing = await prisma.exercise.findUnique({
    where: { positionPhaseId: phase.id },
    select: { id: true },
  });

  if (existing) {
    throw new UserError("Questa fase ha già un esercizio");
  }

  const exercise = await prisma.$transaction(async (tx) => {
    const newExercise = await tx.exercise.create({
      data: {
        title,
        positionId: phase.positionId,
        positionPhaseId: phase.id,
        timeLimit,
        createdBy: actor.userId,
      },
      select: { id: true },
    });
    await syncExerciseQuestions(
      tx,
      newExercise.id,
      parsed.data.questions,
      actor.userId,
    );
    return newExercise;
  });

  return { exerciseId: exercise.id, positionId: phase.positionId, created: true };
}

/**
 * Detach the exercise of a phase, leaving the phase without one and keeping
 * the exercise in the library. The phase can then get a new exercise, created
 * or copied; the attempts already recorded keep pointing at this exercise.
 */
export async function detachExerciseFromPhase(
  actor: Actor,
  exerciseId: string,
): Promise<{ positionId: string; positionPhaseId: string }> {

  const exercise = await findOrThrow(
    prisma.exercise.findUnique({
      where: { id: exerciseId },
      select: { positionId: true, positionPhaseId: true },
    }),
    "Esercizio non trovato o accesso negato.",
  );

  if (!exercise.positionPhaseId) {
    throw new UserError("L'esercizio non è collegato a una fase.");
  }
  await assertPhasePreparer(prisma, actor, exercise.positionPhaseId);

  await prisma.exercise.update({
    where: { id: exerciseId },
    data: { positionPhaseId: null },
  });

  return {
    positionId: exercise.positionId,
    positionPhaseId: exercise.positionPhaseId,
  };
}

/**
 * Deletes an exercise; its questions are unlinked by cascade. Returns the
 * position, for the caller's cache invalidation.
 */
export async function deleteExercise(actor: Actor, id: string) {
  await assertAdmin(prisma, actor);
  const exercise = await prisma.exercise.findUnique({
    where: { id },
    select: { positionId: true },
  });
  if (!exercise) {
    throw new ExerciseSystemError(
      "Exercise not found",
      ExerciseErrorCode.EXERCISE_NOT_FOUND,
      { exerciseId: id },
    );
  }
  await prisma.exercise.delete({ where: { id } });
  return { exerciseId: id, positionId: exercise.positionId ?? undefined };
}
