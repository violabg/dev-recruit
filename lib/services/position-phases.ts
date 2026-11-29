/**
 * Position phases
 *
 * The phases of a position: add, edit, remove and reorder. Domain logic only:
 * no Next.js import and no cache call; the callers invalidate the cache.
 *
 * Every function receives the actor of the operation and applies no actor
 * check: the only three checks of the knowledge live in the actions.
 */

import prisma from "@/lib/prisma";
import {
  positionPhaseFormSchema,
  type PositionPhaseFormData,
} from "@/lib/schemas/position-phase";
import type { Actor } from "./actor";
import { assertPhaseNotReached as assertNoApplicationPhase } from "./application-phases";
import { UserError } from "./user-error";

/**
 * The single place of the removal rule: a phase an application has already
 * reached cannot be removed.
 */
export async function assertPhaseNotReached(phaseId: string): Promise<void> {
  await assertNoApplicationPhase(prisma, phaseId);
}

/** Adds a phase after the last one, beyond the phases of the template. */
export async function addPositionPhase(
  actor: Actor,
  positionId: string,
  input: PositionPhaseFormData,
): Promise<{ phaseId: string }> {
  void actor;
  const payload = positionPhaseFormSchema.parse(input);

  const last = await prisma.positionPhase.findFirst({
    where: { positionId },
    orderBy: { order: "desc" },
    select: { order: true },
  });

  const phase = await prisma.positionPhase.create({
    data: {
      positionId,
      name: payload.name,
      type: payload.type,
      order: (last?.order ?? -1) + 1,
    },
    select: { id: true },
  });

  return { phaseId: phase.id };
}

/** Changes the name and the type of one phase. */
export async function updatePositionPhase(
  actor: Actor,
  phaseId: string,
  input: PositionPhaseFormData,
): Promise<{ positionId: string }> {
  void actor;
  const payload = positionPhaseFormSchema.parse(input);

  const phase = await prisma.positionPhase.findUnique({
    where: { id: phaseId },
    select: { positionId: true },
  });

  if (!phase) {
    throw new UserError("Fase non trovata");
  }

  await prisma.positionPhase.update({
    where: { id: phaseId },
    data: { name: payload.name, type: payload.type },
  });

  return { positionId: phase.positionId };
}

/**
 * Removes a phase: the database cascade removes its preparation and test.
 * A phase an application has reached is refused by assertPhaseNotReached.
 */
export async function removePositionPhase(
  actor: Actor,
  phaseId: string,
): Promise<{ positionId: string }> {
  void actor;
  await assertPhaseNotReached(phaseId);

  const phase = await prisma.positionPhase.findUnique({
    where: { id: phaseId },
    select: { positionId: true },
  });

  if (!phase) {
    throw new UserError("Fase non trovata");
  }

  await prisma.positionPhase.delete({ where: { id: phaseId } });

  return { positionId: phase.positionId };
}

/**
 * Rewrites the order of the phases from 1 in the given order. The unique
 * order constraint forces temporary negative orders before the final ones.
 */
export async function reorderPositionPhases(
  actor: Actor,
  positionId: string,
  orderedPhaseIds: string[],
): Promise<void> {
  void actor;

  const phases = await prisma.positionPhase.findMany({
    where: { positionId },
    select: { id: true },
  });

  const phaseIds = new Set(phases.map((phase) => phase.id));
  const validOrder =
    orderedPhaseIds.length === phaseIds.size &&
    new Set(orderedPhaseIds).size === orderedPhaseIds.length &&
    orderedPhaseIds.every((phaseId) => phaseIds.has(phaseId));

  if (!validOrder) {
    throw new UserError("Ordine delle fasi non valido");
  }

  await prisma.$transaction(async (tx) => {
    for (const [index, phaseId] of orderedPhaseIds.entries()) {
      await tx.positionPhase.update({
        where: { id: phaseId },
        data: { order: -(index + 1) },
      });
    }

    for (const [index, phaseId] of orderedPhaseIds.entries()) {
      await tx.positionPhase.update({
        where: { id: phaseId },
        data: { order: index + 1 },
      });
    }
  });
}
