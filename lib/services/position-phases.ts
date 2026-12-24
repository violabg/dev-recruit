/**
 * Position phases
 *
 * The phases of a position: add, edit, remove and reorder. Domain logic only:
 * no Next.js import and no cache call; the callers invalidate the cache.
 *
 * Every function refuses anyone but the position's responsible or an admin
 * (assertOrganizer) before it writes.
 */

import { db } from "@/lib/db";
import { countRows } from "@/lib/db-query";
import {
  positionPhaseFormSchema,
  type PositionPhaseFormData,
} from "@/lib/schemas/position-phase";
import { CLOSED_STAGES } from "@/lib/utils/application-stage";
import { assertOrganizer } from "./access";
import type { Actor } from "./actor";
import { assertPhaseNotReached as assertNoApplicationPhase } from "./application-phases";
import { findOrThrow } from "./find-or-throw";
import { UserError } from "./user-error";

/**
 * The single place of the removal rule: a phase an application has already
 * reached cannot be removed.
 */
export async function assertPhaseNotReached(phaseId: string): Promise<void> {
  await assertNoApplicationPhase(db, phaseId);
}

/**
 * Adds a phase after the last one, beyond the phases of the template. Refused
 * while an application of the position waits for its final decision.
 */
export async function addPositionPhase(
  actor: Actor,
  positionId: string,
  input: PositionPhaseFormData,
): Promise<{ phaseId: string }> {
  const payload = positionPhaseFormSchema.parse(input);
  await assertOrganizer(db, actor, positionId);

  const last = await db.orm.public.PositionPhase.where({ positionId })
    .select("id", "order")
    .orderBy((p) => p.order.desc())
    .first();

  // An open application whose last phase is advanced waits for the final
  // decision, which a new last phase would refuse. A decided application is
  // always closed: recording sets the stage, and reopening clears the decision.
  const waitingForDecision =
    last &&
    (await countRows(
      db.orm.public.Application.where((a) =>
        a.stage.notIn([...CLOSED_STAGES]),
      ).where((a) =>
        a.phases.some({ positionPhaseId: last.id, status: "advanced" }),
      ),
    ));

  if (waitingForDecision) {
    throw new UserError(
      "Una candidatura aspetta la decisione finale: registrala prima di aggiungere una fase",
    );
  }

  const phase = await db.orm.public.PositionPhase.select("id").create({
    positionId,
    name: payload.name,
    type: payload.type,
    order: (last?.order ?? -1) + 1,
  });

  return { phaseId: phase.id };
}

/** Changes the name and the type of one phase. */
export async function updatePositionPhase(
  actor: Actor,
  phaseId: string,
  input: PositionPhaseFormData,
): Promise<{ positionId: string }> {
  const payload = positionPhaseFormSchema.parse(input);

  const phase = await findOrThrow(
    db.orm.public.PositionPhase.where({ id: phaseId })
      .select("positionId")
      .first(),
    "Fase non trovata",
  );
  await assertOrganizer(db, actor, phase.positionId);

  await db.orm.public.PositionPhase.where({ id: phaseId }).updateFirst({
    name: payload.name,
    type: payload.type,
  });

  return { positionId: phase.positionId };
}

/**
 * Removes a phase: the database cascade removes its preparation and exercise.
 * A phase an application has reached is refused by assertPhaseNotReached.
 */
export async function removePositionPhase(
  actor: Actor,
  phaseId: string,
): Promise<{ positionId: string }> {
  const phase = await findOrThrow(
    db.orm.public.PositionPhase.where({ id: phaseId })
      .select("positionId")
      .first(),
    "Fase non trovata",
  );
  await assertOrganizer(db, actor, phase.positionId);
  await assertPhaseNotReached(phaseId);

  await db.orm.public.PositionPhase.where({ id: phaseId }).deleteFirst();

  return { positionId: phase.positionId };
}

/**
 * Rewrites the order of the phases from 1 in the given order. The unique
 * order constraint forces temporary negative orders before the final ones.
 * The relative order of a phase an application has reached never changes:
 * the current and next phase of an application derive from the order. Phases
 * nobody has reached can still move among themselves.
 */
export async function reorderPositionPhases(
  actor: Actor,
  positionId: string,
  orderedPhaseIds: string[],
): Promise<void> {
  await assertOrganizer(db, actor, positionId);

  // One application phase is enough to tell that the phase was reached
  const phases = await db.orm.public.PositionPhase.where({ positionId })
    .select("id")
    .include("applicationPhases", (p) => p.select("id").limit(1))
    .orderBy((p) => p.order.asc())
    .all();

  const phaseIds = new Set(phases.map((phase) => phase.id));
  const validOrder =
    orderedPhaseIds.length === phaseIds.size &&
    new Set(orderedPhaseIds).size === orderedPhaseIds.length &&
    orderedPhaseIds.every((phaseId) => phaseIds.has(phaseId));

  if (!validOrder) {
    throw new UserError("Ordine delle fasi non valido");
  }

  const currentIds = phases.map((phase) => phase.id);
  const reached = phases.filter((phase) => phase.applicationPhases.length > 0);

  // For every reached phase the phases before it must stay the same ones
  for (const { id: phaseId } of reached) {
    const before = (ids: string[]) =>
      ids.slice(0, ids.indexOf(phaseId)).sort().join("|");

    if (before(currentIds) !== before(orderedPhaseIds)) {
      throw new UserError(
        "Le fasi già raggiunte da una candidatura non si possono spostare",
      );
    }
  }

  await db.transaction(async (tx) => {
    for (const [index, phaseId] of orderedPhaseIds.entries()) {
      await tx.orm.public.PositionPhase.where({ id: phaseId }).updateFirst({
        order: -(index + 1),
      });
    }

    for (const [index, phaseId] of orderedPhaseIds.entries()) {
      await tx.orm.public.PositionPhase.where({ id: phaseId }).updateFirst({
        order: index + 1,
      });
    }
  });
}
