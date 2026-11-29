"use server";
import { redirect } from "next/navigation";
import { requireUser } from "../auth-server";
import prisma from "../prisma";
import {
  PositionCreateData,
  positionCreateSchema,
  PositionEditData,
  positionEditSchema,
  UpdatePositionStatusInput,
  updatePositionStatusSchema,
} from "../schemas";
import { toActor } from "../services/actor";
import {
  createPosition,
  deletePosition,
  updatePosition,
} from "../services/positions";
import {
  invalidatePositionCache,
  invalidatePositionPhaseCache,
} from "../utils/cache-utils";
import { runAction, UserError } from "./run-action";

export async function createPositionAction(values: PositionCreateData) {
  return runAction("createPositionAction", async () => {
    const user = await requireUser();
    const payload = positionCreateSchema.parse(values);
    const { positionId } = await createPosition(toActor(user), payload);

    invalidatePositionCache(positionId);
    invalidatePositionPhaseCache(positionId);

    redirect(`/dashboard/positions/${positionId}?tab=percorso`);
  });
}

export async function updatePositionAction(id: string, values: PositionEditData) {
  return runAction("updatePositionAction", async () => {
    const user = await requireUser();
    const payload = positionEditSchema.parse(values);
    await updatePosition(toActor(user), id, payload);

    invalidatePositionCache(id);
    invalidatePositionPhaseCache(id);

    redirect(`/dashboard/positions/${id}`);
  });
}

/**
 * Open, close or reopen a position. Every transition is allowed; closing
 * deletes nothing: applications, assessments and evaluations stay.
 */
export async function updatePositionStatusAction(
  input: UpdatePositionStatusInput,
) {
  return runAction("updatePositionStatusAction", async () => {
    await requireUser();
    const { positionId, status } = updatePositionStatusSchema.parse(input);

    const existing = await prisma.position.findUnique({
      where: { id: positionId },
      select: { id: true },
    });

    if (!existing) {
      throw new UserError("Posizione non trovata");
    }

    await prisma.position.update({
      where: { id: positionId },
      data: { status },
    });

    invalidatePositionCache(positionId);

    return { status };
  });
}

export async function deletePositionAction(id: string) {
  return runAction("deletePositionAction", async () => {
    const user = await requireUser();
    await deletePosition(toActor(user), id);

    // The id makes getPositionById(id) expire too; the delete flag expires
    // the phases and everything the database cascade removed with them.
    invalidatePositionCache(id, { deleted: true });
    invalidatePositionPhaseCache(id, undefined, { deleted: true });

    redirect("/dashboard/positions");
  });
}
