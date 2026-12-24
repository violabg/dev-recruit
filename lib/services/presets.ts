/**
 * Presets
 *
 * The saved generation settings of an exercise, shared by everyone: every
 * user creates them, only an admin edits or deletes them. Domain only: no
 * Next.js import.
 */

import { db } from "@/lib/db";
import type { CreatePresetInput, UpdatePresetInput } from "@/lib/schemas";
import { assertActorEnabled, type Actor } from "./actor";
import { findOrThrow } from "./find-or-throw";
import { assertAdmin } from "./access";
import { UserError } from "./user-error";

const NOT_FOUND_MESSAGE = "Preset non trovato";
const DUPLICATE_NAME_MESSAGE = "Esiste già un preset con questo nome";

const assertPresetExists = (id: string) =>
  findOrThrow(
    db.orm.public.Preset.where({ id }).select("id").first(),
    NOT_FOUND_MESSAGE,
  );

async function assertNameFree(name: string, exceptId?: string) {
  const duplicate = await db.orm.public.Preset.where({ name })
    .with((q) => exceptId && q.where((p) => p.id.neq(exceptId)))
    .select("id")
    .first();
  if (duplicate) throw new UserError(DUPLICATE_NAME_MESSAGE);
}

export async function createPreset(actor: Actor, data: CreatePresetInput) {
  await assertActorEnabled(db, actor);
  await assertNameFree(data.name);
  return db.orm.public.Preset.select("id").create(data);
}

export async function updatePreset(
  actor: Actor,
  id: string,
  data: UpdatePresetInput,
) {
  await assertAdmin(db, actor);
  await assertPresetExists(id);
  if (data.name !== undefined) await assertNameFree(data.name, id);
  return findOrThrow(
    db.orm.public.Preset.where({ id }).select("id").updateFirst(data),
    NOT_FOUND_MESSAGE,
  );
}

export async function deletePreset(actor: Actor, id: string) {
  await assertAdmin(db, actor);
  await assertPresetExists(id);
  await db.orm.public.Preset.where({ id }).deleteFirst();
}
