/**
 * Presets
 *
 * The saved generation settings of an exercise. Domain only: no Next.js
 * import.
 */

import prisma from "@/lib/prisma";
import type { Prisma } from "@/lib/prisma/client";
import type { CreatePresetInput, UpdatePresetInput } from "@/lib/schemas";
import { findOrThrow } from "./find-or-throw";

const NOT_FOUND_MESSAGE = "Preset non trovato";

const assertPresetExists = (id: string) =>
  findOrThrow(
    prisma.preset.findUnique({ where: { id }, select: { id: true } }),
    NOT_FOUND_MESSAGE,
  );

export async function createPreset(data: CreatePresetInput) {
  return prisma.preset.create({
    data: data as Prisma.PresetCreateInput,
    select: { id: true },
  });
}

export async function updatePreset(id: string, data: UpdatePresetInput) {
  await assertPresetExists(id);
  return prisma.preset.update({
    where: { id },
    data: data as Prisma.PresetUpdateInput,
    select: { id: true },
  });
}

export async function deletePreset(id: string) {
  await assertPresetExists(id);
  await prisma.preset.delete({ where: { id } });
}
