/**
 * Phase preparations
 *
 * Saves the whole preparation of one phase: checklist items, questions and
 * predefined interviewers, with an optimistic version. Domain logic only: no
 * Next.js import and no cache call; the caller invalidates the cache.
 *
 * The preparation is shared by every candidate of the phase: it never holds
 * candidate data.
 */

import prisma from "@/lib/prisma";
import {
  phasePreparationFormSchema,
  type PhasePreparationFormData,
} from "@/lib/schemas/phase-preparation";
import type { Actor } from "./actor";
import { UserError } from "./user-error";

const VERSION_CONFLICT_MESSAGE =
  "La preparazione è stata modificata da un altro utente. Ricarica la pagina.";
const INVALID_INTERVIEWER_MESSAGE = "Intervistatore non valido";

/**
 * Replaces the items and the predefined interviewers of a phase preparation,
 * incrementing its version. Only non-banned users with the interviewer actor
 * can be predefined interviewers.
 */
export async function savePhasePreparation(
  actor: Actor,
  input: PhasePreparationFormData,
): Promise<{ version: number; positionId: string }> {
  void actor;
  const payload = phasePreparationFormSchema.parse(input);

  const phase = await prisma.positionPhase.findUnique({
    where: { id: payload.positionPhaseId },
    select: { positionId: true },
  });

  if (!phase) {
    throw new UserError("Fase non trovata");
  }

  const stored = await prisma.phasePreparation.findUnique({
    where: { positionPhaseId: payload.positionPhaseId },
    select: { version: true },
  });

  const storedVersion = stored?.version ?? 0;

  if (storedVersion !== payload.version) {
    throw new UserError(VERSION_CONFLICT_MESSAGE);
  }

  if (payload.interviewerIds.length > 0) {
    const users = await prisma.user.findMany({
      where: { id: { in: payload.interviewerIds } },
      select: { id: true, banned: true, actor: true },
    });
    const usersById = new Map(users.map((user) => [user.id, user]));

    const valid = payload.interviewerIds.every((userId) => {
      const user = usersById.get(userId);
      return Boolean(user) && !user?.banned && user?.actor === "interviewer";
    });

    if (!valid) {
      throw new UserError(INVALID_INTERVIEWER_MESSAGE);
    }
  }

  const version = storedVersion + 1;

  await prisma.$transaction(async (tx) => {
    const preparation = await tx.phasePreparation.upsert({
      where: { positionPhaseId: payload.positionPhaseId },
      create: { positionPhaseId: payload.positionPhaseId, version },
      update: { version },
      select: { id: true },
    });

    await tx.phasePreparationItem.deleteMany({
      where: { preparationId: preparation.id },
    });
    await tx.phasePreparationInterviewer.deleteMany({
      where: { preparationId: preparation.id },
    });

    if (payload.items.length > 0) {
      await tx.phasePreparationItem.createMany({
        data: payload.items.map((item, index) => ({
          preparationId: preparation.id,
          kind: item.kind,
          text: item.text,
          origin: item.origin,
          order: index + 1,
        })),
      });
    }

    if (payload.interviewerIds.length > 0) {
      await tx.phasePreparationInterviewer.createMany({
        data: payload.interviewerIds.map((userId) => ({
          preparationId: preparation.id,
          userId,
        })),
      });
    }
  });

  return { version, positionId: phase.positionId };
}
