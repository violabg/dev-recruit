/**
 * Reference data
 *
 * The lists the position form chooses from (skills, levels, contracts):
 * every user adds an item, only an admin edits, reorders or deletes one.
 * A label is unique inside its category: a label equal to another but for
 * case, accents, spaces or punctuation is refused; a known other name or a
 * close spelling of an item is added only once confirmed (see
 * classifyLabel). Every write returns the category, for the caller's cache
 * invalidation. Domain only: no Next.js import.
 */

import prisma from "@/lib/prisma";
import type { ReferenceDataFormData } from "@/lib/schemas/reference-data";
import { assertActorEnabled, type Actor } from "./actor";
import { UserError } from "./user-error";
import { assertAdmin } from "./access";
import { classifyLabel, type UnconfirmedLabel } from "../utils/reference-labels";

const duplicateMessage = (label: string) => `«${label}» è già nell'elenco`;

async function labelsOf(category: string, exceptId?: string) {
  const items = await prisma.referenceData.findMany({
    where: { category, ...(exceptId ? { id: { not: exceptId } } : {}) },
    orderBy: { order: "asc" },
    select: { label: true },
  });
  return items.map((item) => item.label);
}

/**
 * Add an item. A known other name or a close spelling of an item comes back
 * as `unconfirmed`, without writing, until the caller sends `confirmed`.
 */
export async function createReferenceData(
  actor: Actor,
  data: ReferenceDataFormData,
  confirmed: boolean,
): Promise<{ category: string; unconfirmed?: UnconfirmedLabel }> {
  await assertActorEnabled(prisma, actor);
  const label = data.label.trim();
  const match = classifyLabel(label, await labelsOf(data.category));
  if (match.kind === "duplicate") throw new UserError(duplicateMessage(match.label));
  if ((match.kind === "alias" || match.kind === "similar") && !confirmed) {
    return { category: data.category, unconfirmed: { kind: match.kind, label: match.label } };
  }

  await prisma.referenceData.create({ data: { ...data, label } });
  return { category: data.category };
}

export async function updateReferenceData(
  actor: Actor,
  id: string,
  data: Partial<ReferenceDataFormData>,
) {
  await assertAdmin(prisma, actor);
  if (data.label !== undefined) {
    const current = await prisma.referenceData.findUnique({ where: { id }, select: { category: true } });
    if (!current) throw new UserError("Elemento non trovato");
    const match = classifyLabel(data.label.trim(), await labelsOf(data.category ?? current.category, id));
    if (match.kind === "duplicate") throw new UserError(duplicateMessage(match.label));
  }
  const item = await prisma.referenceData.update({
    where: { id },
    data: data.label === undefined ? data : { ...data, label: data.label.trim() },
    select: { category: true },
  });
  return item.category;
}

export async function deleteReferenceData(actor: Actor, id: string) {
  await assertAdmin(prisma, actor);
  const item = await prisma.referenceData.delete({ where: { id }, select: { category: true } });
  return item.category;
}

/** The items of a category in the given order */
export async function reorderReferenceData(actor: Actor, itemIds: string[]) {
  await assertAdmin(prisma, actor);
  await prisma.$transaction(
    itemIds.map((id, order) =>
      prisma.referenceData.update({ where: { id }, data: { order } }),
    ),
  );
}
