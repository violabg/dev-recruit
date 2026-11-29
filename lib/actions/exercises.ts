"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "../auth-server";
import prisma from "../prisma";
import {
  baseSchemas,
  generateQuestionParamsSchema,
  generateExerciseSchema,
  questionSchemas,
  type GenerateExerciseInput,
  type SaveExerciseInput,
} from "../schemas";
import { toActor } from "../services/actor";
import { aiExerciseService, GenerateQuestionParams } from "../services/ai-service";
import { ExerciseErrorCode, ExerciseSystemError } from "../services/error-handler";
import { logger } from "../services/logger";
import {
  invalidatePhasePreparationCache,
  invalidateExerciseCache,
} from "../utils/cache-utils";
import {
  detachExerciseFromPhase,
  saveExercise,
} from "../services/exercises";
import { runAction, UserError } from "./run-action";

/**
 * Ask the AI for an exercise for a position. Nothing is saved: the result goes to
 * the exercise editor, and upsertExerciseAction stores it when the user saves.
 */
export async function generateNewExerciseAction(input: GenerateExerciseInput) {
  return runAction("generateNewExerciseAction", async () => {
    await requireUser();
    const { positionId, ...config } = generateExerciseSchema.parse(input);

    const position = await prisma.position.findUnique({
      where: { id: positionId },
      select: {
        id: true,
        title: true,
        experienceLevel: true,
        skills: true,
        description: true,
      },
    });

    if (!position) {
      throw new ExerciseSystemError(
        "Position not found or access denied",
        ExerciseErrorCode.POSITION_NOT_FOUND,
        { positionId },
      );
    }

    return aiExerciseService.generateExercise({
      positionTitle: position.title,
      experienceLevel: position.experienceLevel,
      skills: position.skills,
      description: position.description || undefined,
      ...config,
    });
  });
}

export async function generateNewQuestionAction(
  params: GenerateQuestionParams,
) {
  return runAction("generateNewQuestionAction", async () => {
    await requireUser();
    const parsed = generateQuestionParamsSchema.parse(params);

    // Generate question using AI service with the new parameter structure
    const question = await aiExerciseService.generateQuestion(parsed);

    const validated = questionSchemas.strict.safeParse(question);
    if (!validated.success) {
      logger.error("Generated question failed validation", {
        issues: validated.error.issues,
      });
      throw new UserError(
        "La domanda generata non è valida. Riprova la generazione.",
      );
    }

    return { question: validated.data };
  });
}

export async function deleteExerciseAction(exerciseId: string) {
  return runAction("deleteExerciseAction", async () => {
    await requireUser();

    const id = baseSchemas.id.parse(exerciseId);

    const exercise = await prisma.exercise.findUnique({
      where: { id },
      select: { positionId: true },
    });

    if (!exercise) {
      throw new ExerciseSystemError("Exercise not found", ExerciseErrorCode.EXERCISE_NOT_FOUND, {
        exerciseId: id,
      });
    }

    await prisma.exercise.delete({ where: { id } });

    // Invalidate cache
    invalidateExerciseCache({
      exerciseId: id,
      positionId: exercise.positionId ?? undefined,
      deleted: true,
    });

    redirect("/dashboard/exercises");
  });
}

/**
 * Create or update an exercise together with its ordered question set through
 * saveExercise. With `exerciseId` it updates that exercise; without it, it creates one
 * for `positionId`. Always returns the exercise id.
 */
export async function upsertExerciseAction(input: SaveExerciseInput) {
  return runAction("upsertExerciseAction", async () => {
    const user = await requireUser();
    const { exerciseId, positionId } = await saveExercise(toActor(user), input);

    invalidateExerciseCache({ exerciseId, positionId });
    if (input.positionPhaseId) {
      invalidatePhasePreparationCache(positionId, input.positionPhaseId);
    }

    return { id: exerciseId };
  });
}

/**
 * Detach an exercise from its phase, leaving the phase without one. The
 * exercise stays in the library, so the phase can get another one.
 */
export async function removeExerciseFromPhaseAction(exerciseId: string) {
  return runAction("removeExerciseFromPhaseAction", async () => {
    const user = await requireUser();
    const id = baseSchemas.id.parse(exerciseId);

    const { positionId, positionPhaseId } = await detachExerciseFromPhase(
      toActor(user),
      id,
    );

    invalidateExerciseCache({ exerciseId: id, positionId });
    invalidatePhasePreparationCache(positionId, positionPhaseId);

    return { id };
  });
}
