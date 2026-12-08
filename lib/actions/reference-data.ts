"use server";

import { requireUser } from "@/lib/auth-server";
import {
  referenceDataFormSchema,
  reorderReferenceDataSchema,
  updateReferenceDataFormSchema,
} from "@/lib/schemas/reference-data";
import {
  createReferenceData,
  deleteReferenceData,
  reorderReferenceData,
  updateReferenceData,
} from "@/lib/services/reference-data";
import { invalidateReferenceDataCache } from "@/lib/utils/cache-utils";
import { runAction } from "./run-action";

export async function createReferenceDataAction(values: unknown) {
  return runAction("createReferenceDataAction", async () => {
    await requireUser();
    const payload = referenceDataFormSchema.parse(values);
    invalidateReferenceDataCache(await createReferenceData(payload));
  });
}

export async function updateReferenceDataAction(values: unknown) {
  return runAction("updateReferenceDataAction", async () => {
    await requireUser();
    const { id, ...data } = updateReferenceDataFormSchema.parse(values);
    invalidateReferenceDataCache(await updateReferenceData(id, data));
  });
}

export async function deleteReferenceDataAction(id: string) {
  return runAction("deleteReferenceDataAction", async () => {
    await requireUser();
    invalidateReferenceDataCache(await deleteReferenceData(id));
  });
}

export async function reorderReferenceDataAction(values: unknown) {
  return runAction("reorderReferenceDataAction", async () => {
    await requireUser();
    const { category, itemIds } = reorderReferenceDataSchema.parse(values);
    await reorderReferenceData(itemIds);
    invalidateReferenceDataCache(category);
  });
}
