/**
 * Positions
 *
 * Position writes throw UserError for expected failures. Callers invalidate
 * the cache after a successful write.
 */

import { getPathTemplateById } from "@/lib/data/path-templates";
import { POSITION_STATUS_PRESENTATION } from "@/lib/presentation/position-status";
import prisma from "@/lib/prisma";
import {
  positionCreateSchema,
  positionEditSchema,
  type PositionStatus,
  type PositionCreateData,
  type PositionEditData,
} from "@/lib/schemas";
import { assertOrganizer } from "./access";
import { assertActorEnabled, type Actor } from "./actor";
import { recordTransfer } from "./history";
import { assertPositionOwnerEligible } from "./position-owner";
import { findOrThrow } from "./find-or-throw";
import { UserError } from "./user-error";

/** Creates a draft and copies any template phases in the same transaction. */
export async function createPosition(
  actor: Actor,
  input: PositionCreateData,
): Promise<{ positionId: string }> {
  await assertActorEnabled(prisma, actor);
  const payload = positionCreateSchema.parse(input);
  const ownerId = payload.ownerId ?? actor.userId;
  await assertPositionOwnerEligible(prisma, ownerId);

  return prisma.$transaction(async (tx) => {
    const template = payload.pathTemplateId
      ? await getPathTemplateById(payload.pathTemplateId)
      : null;

    if (payload.pathTemplateId && !template) {
      throw new UserError("Modello di percorso non trovato");
    }

    const position = await tx.position.create({
      data: {
        title: payload.title,
        description: payload.description?.trim() || null,
        experienceLevel: payload.experienceLevel ?? "",
        skills: payload.skills ?? [],
        softSkills: payload.softSkills ?? [],
        contractType: payload.contractType?.trim() || null,
        engagementType: payload.engagementType,
        pathTemplateId: template?.id ?? null,
        ownerId,
        // A new position is set up as a draft and opened from its page
        status: "draft",
        createdBy: actor.userId,
        ...(template
          ? {
              phases: {
                create: template.phases.map((phase) => ({
                  name: phase.name,
                  type: phase.type,
                  order: phase.order,
                })),
              },
            }
          : {}),
      },
      select: { id: true },
    });

    return { positionId: position.id };
  });
}

/**
 * Updates the position. The engagement type can change only while the
 * position has no application; the responsible and the optional fields are
 * always editable, and a new responsible is recorded as a transfer.
 */
export async function updatePosition(
  actor: Actor,
  positionId: string,
  input: PositionEditData,
): Promise<void> {
  const payload = positionEditSchema.parse(input);
  await assertOrganizer(prisma, actor, positionId);

  const existing = await findOrThrow(
    prisma.position.findUnique({
      where: { id: positionId },
      select: { engagementType: true, ownerId: true },
    }),
    "Posizione non trovata",
  );

  await assertPositionOwnerEligible(prisma, payload.ownerId);

  if (
    payload.engagementType &&
    payload.engagementType !== existing.engagementType
  ) {
    const applications = await prisma.application.count({
      where: { positionId },
    });

    if (applications > 0) {
      throw new UserError(
        "Il tipo di ingaggio non si cambia dopo la prima candidatura",
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.position.update({
      where: { id: positionId },
      data: {
        title: payload.title,
        description: payload.description?.trim() || null,
        ownerId: payload.ownerId,
        ...(payload.engagementType
          ? { engagementType: payload.engagementType }
          : {}),
        ...(payload.experienceLevel !== undefined
          ? { experienceLevel: payload.experienceLevel }
          : {}),
        ...(payload.skills !== undefined ? { skills: payload.skills } : {}),
        ...(payload.softSkills !== undefined
          ? { softSkills: payload.softSkills }
          : {}),
        ...(payload.contractType !== undefined
          ? { contractType: payload.contractType.trim() || null }
          : {}),
      },
    });
    await recordTransfer(tx, {
      positionId,
      fromId: existing.ownerId,
      toId: payload.ownerId,
      authorId: actor.userId,
    });
  });
}

/**
 * Deletes a position and, by cascade, its phases, their preparations and
 * exercises. A position with applications is closed, never deleted.
 */
export async function deletePosition(
  actor: Actor,
  positionId: string,
): Promise<void> {
  const position = await findOrThrow(
    prisma.position.findUnique({
      where: { id: positionId },
      select: { id: true },
    }),
    "Posizione non trovata",
  );
  await assertOrganizer(prisma, actor, position.id);

  const applications = await prisma.application.count({
    where: { positionId },
  });

  if (applications > 0) {
    throw new UserError(
      "La posizione ha candidature: chiudila invece di eliminarla",
    );
  }

  await prisma.position.delete({ where: { id: positionId } });
}

export const NO_PHASES_MESSAGE =
  "Aggiungi almeno una fase al percorso per aprire la posizione";

/** An open position needs a path: "In selezione" enters its first phase. */
async function assertHasPhases(positionId: string): Promise<void> {
  const phases = await prisma.positionPhase.count({ where: { positionId } });
  if (phases === 0) {
    throw new UserError(NO_PHASES_MESSAGE);
  }
}

/** Status as it reads inside a sentence ("La posizione è già …") */
const STATUS_LABELS: Record<PositionStatus, string> = {
  draft: "in bozza",
  open: "aperta",
  closed: "chiusa",
};


/** Allowed moves of Position.status: publish, close, reopen. */
const STATUS_TRANSITIONS: Record<PositionStatus, PositionStatus[]> = {
  draft: ["open"],
  open: ["closed"],
  closed: ["open"],
};

/**
 * Opens, closes or reopens a position. A closed position never goes back to
 * draft; closing deletes nothing. The same status is refused. Opening and
 * reopening need at least one phase.
 */
export async function updatePositionStatus(
  actor: Actor,
  positionId: string,
  status: PositionStatus,
): Promise<{ status: PositionStatus }> {

  const position = await findOrThrow(
    prisma.position.findUnique({
      where: { id: positionId },
      select: { status: true },
    }),
    "Posizione non trovata",
  );

  await assertOrganizer(prisma, actor, positionId);
  const current = position.status as PositionStatus;

  if (current === status) {
    throw new UserError(`La posizione è già ${STATUS_LABELS[status]}`);
  }
  if (!STATUS_TRANSITIONS[current].includes(status)) {
    throw new UserError(
      `Una posizione ${STATUS_LABELS[current]} non può passare allo stato ${POSITION_STATUS_PRESENTATION[status].label}`,
    );
  }

  if (status === "open") {
    await assertHasPhases(positionId);
  }

  await prisma.position.update({
    where: { id: positionId },
    data: { status },
  });

  return { status };
}
