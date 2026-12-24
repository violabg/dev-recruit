"use server";
import { routes } from "@/lib/routes";
import { redirect } from "next/navigation";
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
  updatePositionStatus,
} from "../services/positions";
import {
  invalidatePositionCache,
  invalidatePositionPhaseCache,
} from "../utils/cache-utils";
import { requireStaff } from "./require-staff";
import { runAction } from "./run-action";

export async function createPositionAction(values: PositionCreateData) {
  return runAction("createPositionAction", async () => {
    const user = await requireStaff();
    const payload = positionCreateSchema.parse(values);
    const { positionId } = await createPosition(toActor(user), payload);

    invalidatePositionCache(positionId);
    invalidatePositionPhaseCache(positionId);

    redirect(routes.position(positionId, "percorso"));
  });
}

export async function updatePositionAction(id: string, values: PositionEditData) {
  return runAction("updatePositionAction", async () => {
    const user = await requireStaff();
    const payload = positionEditSchema.parse(values);
    await updatePosition(toActor(user), id, payload);

    invalidatePositionCache(id);
    invalidatePositionPhaseCache(id);

    redirect(routes.position(id));
  });
}

/**
 * Open, close or reopen a position (transitions are decided by the service).
 * Closing deletes nothing: applications, exercise attempts and evaluations stay.
 */
export async function updatePositionStatusAction(
  input: UpdatePositionStatusInput,
) {
  return runAction("updatePositionStatusAction", async () => {
    const user = await requireStaff();
    const { positionId, status } = updatePositionStatusSchema.parse(input);
    const result = await updatePositionStatus(toActor(user), positionId, status);

    invalidatePositionCache(positionId);

    return result;
  });
}

export async function deletePositionAction(id: string) {
  return runAction("deletePositionAction", async () => {
    const user = await requireStaff();
    await deletePosition(toActor(user), id);

    // The id makes getPositionById(id) expire too; the delete flag expires
    // the phases and everything the database cascade removed with them.
    invalidatePositionCache(id, { deleted: true });
    invalidatePositionPhaseCache(id, undefined, { deleted: true });
  });
}
