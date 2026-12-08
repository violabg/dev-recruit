/**
 * Reference data
 *
 * The admin lists the position form chooses from (skills, levels, contracts).
 * A label is unique inside its category. Every write returns the category,
 * for the caller's cache invalidation. Domain only: no Next.js import.
 */

import prisma from "@/lib/prisma";
import type { ReferenceDataFormData } from "@/lib/schemas/reference-data";
import { UserError } from "./user-error";

export async function createReferenceData(data: ReferenceDataFormData) {
  const existing = await prisma.referenceData.findUnique({
    where: { category_label: { category: data.category, label: data.label } },
    select: { id: true },
  });
  if (existing) throw new UserError("Questo elemento esiste già");

  await prisma.referenceData.create({ data });
  return data.category;
}

export async function updateReferenceData(
  id: string,
  data: Partial<ReferenceDataFormData>,
) {
  const item = await prisma.referenceData.update({ where: { id }, data });
  return item.category;
}

export async function deleteReferenceData(id: string) {
  const item = await prisma.referenceData.delete({ where: { id } });
  return item.category;
}

/** The items of a category in the given order */
export async function reorderReferenceData(itemIds: string[]) {
  await prisma.$transaction(
    itemIds.map((id, order) =>
      prisma.referenceData.update({ where: { id }, data: { order } }),
    ),
  );
}
