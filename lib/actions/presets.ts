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
import { createPreset, deletePreset, updatePreset } from "../services/presets";
import { invalidatePresetCache } from "../utils/cache-utils";
import { runAction } from "./run-action";

export async function createPresetAction(data: CreatePresetInput) {
  return runAction("createPresetAction", async () => {
    await requireUser();
    const preset = await createPreset(createPresetSchema.parse(data));
    invalidatePresetCache(preset.id);
    return { presetId: preset.id };
  });
}

export async function updatePresetAction(
  presetId: string,
  data: UpdatePresetInput,
) {
  return runAction("updatePresetAction", async () => {
    await requireUser();
    const preset = await updatePreset(presetId, updatePresetSchema.parse(data));
    invalidatePresetCache(preset.id);
    return { presetId: preset.id };
  });
}

export async function deletePresetAction(presetId: string) {
  return runAction("deletePresetAction", async () => {
    await requireUser();
    await deletePreset(presetId);
    invalidatePresetCache(presetId);
    redirect(routes.presets());
  });
}
