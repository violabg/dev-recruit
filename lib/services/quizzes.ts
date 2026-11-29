/**
 * Quizzes
 *
 * The single save path of a quiz with its ordered questions, shared by the
 * dashboard and MCP. Domain logic only: no Next.js import and no cache call.
 * It throws UserError for expected failures; the callers invalidate the
 * cache.
 */

import prisma from "@/lib/prisma";
import type { Prisma } from "@/lib/prisma/client";
import {
  saveQuizSchema,
  type FlexibleQuestion,
  type SaveQuizInput,
} from "@/lib/schemas";
import { mapQuizQuestionsToFlexible } from "@/lib/utils/question-utils";
import { assertActorEnabled, type Actor } from "./actor";
import { syncQuizQuestions } from "./quiz-questions";
import { UserError } from "./user-error";

/**
 * A quiz loaded to be copied: its questions ordered by `order` ascending.
 */
export type QuizCopySource = {
  id: string;
  positionId: string;
  title: string;
  timeLimit: number | null;
  quizQuestions: Array<
    Prisma.QuizQuestionGetPayload<{ include: { question: true } }>
  >;
};

/**
 * Create or update a quiz together with its ordered question set.
 * With `quizId` it updates that quiz, keeping its links; without it, it
 * creates the test of `positionPhaseId`, authored by the actor.
 */
export async function saveQuiz(
  actor: Actor,
  input: SaveQuizInput,
): Promise<{ quizId: string; positionId: string; created: boolean }> {
  await assertActorEnabled(prisma, actor);

  const parsed = saveQuizSchema.safeParse(input);
  if (!parsed.success) {
    throw new UserError(
      parsed.error.issues[0]?.message ?? "Dati del test non validi",
    );
  }
  const { quizId, positionPhaseId, title, timeLimit } = parsed.data;

  if (quizId) {
    const quiz = await prisma.quiz.findUnique({
      where: { id: quizId },
      select: { positionId: true },
    });

    if (!quiz) {
      throw new UserError("Test non trovato o accesso negato.");
    }

    await prisma.$transaction(async (tx) => {
      await tx.quiz.update({
        where: { id: quizId },
        data: { title, timeLimit },
      });
      await syncQuizQuestions(tx, quizId, parsed.data.questions, actor.userId);
    });

    return { quizId, positionId: quiz.positionId, created: false };
  }

  if (!positionPhaseId) {
    throw new UserError("La fase è obbligatoria per creare un test");
  }

  const phase = await prisma.positionPhase.findUnique({
    where: { id: positionPhaseId },
    select: { id: true, positionId: true },
  });

  if (!phase) {
    throw new UserError("Fase non trovata");
  }

  const quiz = await prisma.$transaction(async (tx) => {
    const newQuiz = await tx.quiz.create({
      data: {
        title,
        positionId: phase.positionId,
        positionPhaseId: phase.id,
        timeLimit,
        createdBy: actor.userId,
      },
      select: { id: true },
    });
    await syncQuizQuestions(
      tx,
      newQuiz.id,
      parsed.data.questions,
      actor.userId,
    );
    return newQuiz;
  });

  return { quizId: quiz.id, positionId: phase.positionId, created: true };
}

/**
 * Create on `positionId` (and optionally on one of its phases) a copy of a
 * quiz with fresh copies of its questions, in the same order. Runs inside the
 * caller's transaction.
 */
export async function copyQuizToPosition(
  tx: Prisma.TransactionClient,
  params: {
    source: QuizCopySource;
    positionId: string;
    positionPhaseId?: string;
    title: string;
    userId: string;
  },
): Promise<{ id: string }> {
  // Copies carry no dbId, so every question is created fresh for the new
  // quiz. Favorite status stays with the original.
  const copies: FlexibleQuestion[] = mapQuizQuestionsToFlexible(
    params.source.quizQuestions,
  ).map(({ dbId: _dbId, isFavorite: _isFavorite, ...question }) => question);

  const quiz = await tx.quiz.create({
    data: {
      title: params.title,
      positionId: params.positionId,
      ...(params.positionPhaseId
        ? { positionPhaseId: params.positionPhaseId }
        : {}),
      timeLimit: params.source.timeLimit,
      createdBy: params.userId,
    },
    select: { id: true },
  });
  await syncQuizQuestions(tx, quiz.id, copies, params.userId);

  return { id: quiz.id };
}

/**
 * Add to a position copies of existing quizzes of other positions, in the
 * given order, each keeping its title and time limit. Runs inside the
 * caller's transaction, so a refusal or a failure writes nothing.
 */
export async function addExistingQuizzesToPosition(
  tx: Prisma.TransactionClient,
  params: { positionId: string; quizIds: string[]; userId: string },
): Promise<{ createdQuizIds: string[] }> {
  const position = await tx.position.findUnique({
    where: { id: params.positionId },
    select: { id: true },
  });

  if (!position) {
    throw new UserError("Posizione non trovata");
  }

  const sources = await tx.quiz.findMany({
    where: { id: { in: params.quizIds } },
    select: {
      id: true,
      positionId: true,
      title: true,
      timeLimit: true,
      quizQuestions: {
        include: { question: true },
        orderBy: { order: "asc" },
      },
    },
  });

  if (sources.length !== params.quizIds.length) {
    throw new UserError("Uno o più test non esistono più");
  }

  if (sources.some((source) => source.positionId === params.positionId)) {
    throw new UserError("Uno o più test appartengono già a questa posizione");
  }

  const sourcesById = new Map(sources.map((source) => [source.id, source]));
  const createdQuizIds: string[] = [];

  for (const quizId of params.quizIds) {
    const source = sourcesById.get(quizId);
    if (!source) {
      throw new UserError("Uno o più test non esistono più");
    }
    const { id } = await copyQuizToPosition(tx, {
      source,
      positionId: params.positionId,
      title: source.title,
      userId: params.userId,
    });
    createdQuizIds.push(id);
  }

  return { createdQuizIds };
}
