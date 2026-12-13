"use server";
import { redirect } from "next/navigation";
import { requireUser } from "../auth-server";
import { routes } from "../routes";
import {
  createPresetSchema,
  updatePresetSchema,
  type CreatePresetInput,
  type UpdatePresetInput,
} from "../schemas";
import { toActor } from "../services/actor";
import { createPreset, deletePreset, updatePreset } from "../services/presets";
import { invalidatePresetCache } from "../utils/cache-utils";
import { runAction } from "./run-action";

export async function createPresetAction(data: CreatePresetInput) {
  return runAction("createPresetAction", async () => {
    const user = await requireUser();
    const preset = await createPreset(
      toActor(user),
      createPresetSchema.parse(data),
    );
    invalidatePresetCache(preset.id);
    return { presetId: preset.id };
  });
}

export async function updatePresetAction(
  presetId: string,
  data: UpdatePresetInput,
) {
  return runAction("updatePresetAction", async () => {
    const user = await requireUser();
    const preset = await updatePreset(
      toActor(user),
      presetId,
      updatePresetSchema.parse(data),
    );
    invalidatePresetCache(preset.id);
    return { presetId: preset.id };
  });
}

export async function deletePresetAction(presetId: string) {
  return runAction("deletePresetAction", async () => {
    const user = await requireUser();
    await deletePreset(toActor(user), presetId);
    invalidatePresetCache(presetId);
    redirect(routes.presets());
  });
}
