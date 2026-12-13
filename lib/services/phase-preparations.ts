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
import { assertOrganizer, assertPhasePreparer } from "./access";
import type { Actor } from "./actor";
import { findOrThrow } from "./find-or-throw";
import { UserError } from "./user-error";

const VERSION_CONFLICT_MESSAGE =
  "La preparazione è stata modificata da un altro utente. Ricarica la pagina.";
const INVALID_INTERVIEWER_MESSAGE = "Intervistatore non valido";

/**
 * Replaces the items and the predefined interviewers of a phase preparation,
 * incrementing its version. Any non-banned user can be a predefined
 * interviewer, a Responsabile included. A save that keeps the predefined
 * interviewers is a preparation (responsible, predefined interviewers,
 * admin); one that changes them is the responsible's or an admin's, and is
 * refused whole to anyone else.
 */
export async function savePhasePreparation(
  actor: Actor,
  input: PhasePreparationFormData,
): Promise<{ version: number; positionId: string }> {
  const payload = phasePreparationFormSchema.parse(input);

  const phase = await findOrThrow(
    prisma.positionPhase.findUnique({
      where: { id: payload.positionPhaseId },
      select: { positionId: true },
    }),
    "Fase non trovata",
  );

  const stored = await prisma.phasePreparation.findUnique({
    where: { positionPhaseId: payload.positionPhaseId },
    select: { version: true, interviewers: { select: { userId: true } } },
  });

  const current = new Set(stored?.interviewers.map((row) => row.userId));
  const wanted = new Set(payload.interviewerIds);
  const keepsInterviewers =
    current.size === wanted.size && [...wanted].every((id) => current.has(id));
  if (keepsInterviewers) {
    await assertPhasePreparer(prisma, actor, payload.positionPhaseId);
  } else {
    await assertOrganizer(prisma, actor, phase.positionId);
  }

  const storedVersion = stored?.version ?? 0;

  if (storedVersion !== payload.version) {
    throw new UserError(VERSION_CONFLICT_MESSAGE);
  }

  if (payload.interviewerIds.length > 0) {
    const users = await prisma.user.findMany({
      where: { id: { in: payload.interviewerIds } },
      select: { id: true, banned: true },
    });
    const usersById = new Map(users.map((user) => [user.id, user]));

    const valid = payload.interviewerIds.every((userId) => {
      const user = usersById.get(userId);
      return Boolean(user) && !user?.banned;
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
