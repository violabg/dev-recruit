"use server";
import { z } from "zod";
import { requireUser } from "../auth-server";
import {
  positionPhaseFormSchema,
  type PositionPhaseFormData,
} from "../schemas";
import { toActor } from "../services/actor";
import {
  addPositionPhase,
  removePositionPhase,
  reorderPositionPhases,
  updatePositionPhase,
} from "../services/position-phases";
import { invalidatePositionPhaseCache } from "../utils/cache-utils";
import { runAction } from "./run-action";

export async function addPositionPhaseAction(
  positionId: string,
  values: PositionPhaseFormData,
) {
  return runAction("addPositionPhaseAction", async () => {
    const user = await requireUser();
    const payload = positionPhaseFormSchema.parse(values);
    const { phaseId } = await addPositionPhase(
      toActor(user),
      positionId,
      payload,
    );

    invalidatePositionPhaseCache(positionId, phaseId);

    return { phaseId };
  });
}

export async function updatePositionPhaseAction(
  phaseId: string,
  values: PositionPhaseFormData,
) {
  return runAction("updatePositionPhaseAction", async () => {
    const user = await requireUser();
    const payload = positionPhaseFormSchema.parse(values);
    const { positionId } = await updatePositionPhase(
      toActor(user),
      phaseId,
      payload,
    );

    invalidatePositionPhaseCache(positionId, phaseId);
  });
}

export async function removePositionPhaseAction(phaseId: string) {
  return runAction("removePositionPhaseAction", async () => {
    const user = await requireUser();
    const { positionId } = await removePositionPhase(toActor(user), phaseId);

    invalidatePositionPhaseCache(positionId, phaseId, { deleted: true });
  });
}

export async function reorderPositionPhasesAction(
  positionId: string,
  orderedPhaseIds: string[],
) {
  return runAction("reorderPositionPhasesAction", async () => {
    const user = await requireUser();
    const ids = z.array(z.string()).parse(orderedPhaseIds);
    await reorderPositionPhases(toActor(user), positionId, ids);

    invalidatePositionPhaseCache(positionId);
  });
}
