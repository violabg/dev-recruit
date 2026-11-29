/**
 * Reasons
 *
 * The admin list of reasons that a stop or a rejection cites. The flow never
 * changes them. The label is unique across reasons. Domain only: no Next.js
 * import.
 */

import prisma from "@/lib/prisma";
import type { ReasonFormData } from "@/lib/schemas/reason";
import { UserError } from "./user-error";

const DUPLICATE_LABEL_MESSAGE = "Esiste già un motivo con questo nome";
const NOT_FOUND_MESSAGE = "Motivo non trovato";

async function assertReasonExists(id: string): Promise<void> {
  const reason = await prisma.reason.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!reason) {
    throw new UserError(NOT_FOUND_MESSAGE);
  }
}

async function assertLabelFree(label: string, exceptId?: string) {
  const duplicate = await prisma.reason.findFirst({
    where: { label, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true },
  });

  if (duplicate) {
    throw new UserError(DUPLICATE_LABEL_MESSAGE);
  }
}

export async function createReason(
  data: ReasonFormData,
): Promise<{ reasonId: string }> {
  await assertLabelFree(data.label);

  const reason = await prisma.reason.create({ data });
  return { reasonId: reason.id };
}

export async function updateReason(
  id: string,
  data: ReasonFormData,
): Promise<void> {
  await assertReasonExists(id);
  await assertLabelFree(data.label, id);

  await prisma.reason.update({ where: { id }, data });
}

export async function deleteReason(id: string): Promise<void> {
  await assertReasonExists(id);

  await prisma.reason.delete({ where: { id } });
}
