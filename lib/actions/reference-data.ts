"use server";

import { requireUser } from "@/lib/auth-server";
import {
  createReferenceDataSchema,
  reorderReferenceDataSchema,
  updateReferenceDataFormSchema,
} from "@/lib/schemas/reference-data";
import {
  createReferenceData,
  deleteReferenceData,
  reorderReferenceData,
  updateReferenceData,
} from "@/lib/services/reference-data";
import { toActor } from "@/lib/services/actor";
import { invalidateReferenceDataCache } from "@/lib/utils/cache-utils";
import { runAction } from "./run-action";
import type { UnconfirmedLabel } from "@/lib/utils/reference-labels";

export async function createReferenceDataAction(values: unknown) {
  return runAction<{ unconfirmed?: UnconfirmedLabel }>("createReferenceDataAction", async () => {
    const user = await requireUser();
    const { confirmed, ...payload } = createReferenceDataSchema.parse(values);
    const { category, unconfirmed } = await createReferenceData(toActor(user), payload, confirmed);
    if (unconfirmed) return { unconfirmed };
    invalidateReferenceDataCache(category);
  });
}

export async function updateReferenceDataAction(values: unknown) {
  return runAction("updateReferenceDataAction", async () => {
    const user = await requireUser();
    const { id, ...data } = updateReferenceDataFormSchema.parse(values);
    invalidateReferenceDataCache(
      await updateReferenceData(toActor(user), id, data),
    );
  });
}

export async function deleteReferenceDataAction(id: string) {
  return runAction("deleteReferenceDataAction", async () => {
    const user = await requireUser();
    invalidateReferenceDataCache(await deleteReferenceData(toActor(user), id));
  });
}

export async function reorderReferenceDataAction(values: unknown) {
  return runAction("reorderReferenceDataAction", async () => {
    const user = await requireUser();
    const { category, itemIds } = reorderReferenceDataSchema.parse(values);
    await reorderReferenceData(toActor(user), itemIds);
    invalidateReferenceDataCache(category);
  });
}
