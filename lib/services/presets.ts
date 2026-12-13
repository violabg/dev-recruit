/**
 * Presets
 *
 * The saved generation settings of an exercise, shared by everyone: every
 * user creates them, only an admin edits or deletes them. Domain only: no
 * Next.js import.
 */

import prisma from "@/lib/prisma";
import type { Prisma } from "@/lib/prisma/client";
import type { CreatePresetInput, UpdatePresetInput } from "@/lib/schemas";
import { assertActorEnabled, type Actor } from "./actor";
import { findOrThrow } from "./find-or-throw";
import { assertAdmin } from "./access";

const NOT_FOUND_MESSAGE = "Preset non trovato";

const assertPresetExists = (id: string) =>
  findOrThrow(
    prisma.preset.findUnique({ where: { id }, select: { id: true } }),
    NOT_FOUND_MESSAGE,
  );

export async function createPreset(actor: Actor, data: CreatePresetInput) {
  await assertActorEnabled(prisma, actor);
  return prisma.preset.create({
    data: data as Prisma.PresetCreateInput,
    select: { id: true },
  });
}

export async function updatePreset(
  actor: Actor,
  id: string,
  data: UpdatePresetInput,
) {
  await assertAdmin(prisma, actor);
  await assertPresetExists(id);
  return prisma.preset.update({
    where: { id },
    data: data as Prisma.PresetUpdateInput,
    select: { id: true },
  });
}

export async function deletePreset(actor: Actor, id: string) {
  await assertAdmin(prisma, actor);
  await assertPresetExists(id);
  await prisma.preset.delete({ where: { id } });
}
