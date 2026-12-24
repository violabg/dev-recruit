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

import { db } from "@/lib/db";
import { countRows } from "@/lib/db-query";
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
    db.orm.public.PositionPhase.where({ id: payload.positionPhaseId })
      .select("positionId")
      .first(),
    "Fase non trovata",
  );

  const stored = await db.orm.public.PhasePreparation.where({
    positionPhaseId: payload.positionPhaseId,
  })
    .select("version")
    .include("interviewers", (p) => p.select("userId"))
    .first();

  const current = new Set(stored?.interviewers.map((row) => row.userId));
  const wanted = new Set(payload.interviewerIds);
  const keepsInterviewers =
    current.size === wanted.size && [...wanted].every((id) => current.has(id));
  if (keepsInterviewers) {
    await assertPhasePreparer(db, actor, payload.positionPhaseId);
  } else {
    await assertOrganizer(db, actor, phase.positionId);
  }

  const storedVersion = stored?.version ?? 0;

  if (storedVersion !== payload.version) {
    throw new UserError(VERSION_CONFLICT_MESSAGE);
  }

  // Every interviewer an enabled user (the form sends each user once)
  const enabled = await countRows(
    db.orm.public.User.where({ banned: false }).where((u) =>
      u.id.in(payload.interviewerIds),
    ),
  );
  if (enabled !== payload.interviewerIds.length) {
    throw new UserError(INVALID_INTERVIEWER_MESSAGE);
  }

  const version = storedVersion + 1;

  await db.transaction(async (tx) => {
    const preparation = await tx.orm.public.PhasePreparation.select(
      "id",
    ).upsert({
      create: { positionPhaseId: payload.positionPhaseId, version },
      update: { version },
      conflictOn: ["positionPhaseId"],
    });

    await tx.orm.public.PhasePreparationItem.where({
      preparationId: preparation.id,
    }).deleteAndCount();
    await tx.orm.public.PhasePreparationInterviewer.where({
      preparationId: preparation.id,
    }).deleteAndCount();

    await tx.orm.public.PhasePreparationItem.createAndCount(
      payload.items.map((item, order) => ({
        preparationId: preparation.id,
        kind: item.kind,
        text: item.text,
        origin: item.origin,
        order,
      })),
    );
    await tx.orm.public.PhasePreparationInterviewer.createAndCount(
      payload.interviewerIds.map((userId) => ({
        preparationId: preparation.id,
        userId,
      })),
    );
  });

  return { version, positionId: phase.positionId };
}
