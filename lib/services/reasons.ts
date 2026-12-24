/**
 * Reasons
 *
 * The admin list of reasons that a stop or a rejection cites. The flow never
 * changes them. The label is unique across reasons. Domain only: no Next.js
 * import.
 */

import { db, type DbTransaction } from "@/lib/db";
import type { ReasonFormData } from "@/lib/schemas/reason";
import { UserError } from "./user-error";

const DUPLICATE_LABEL_MESSAGE = "Esiste già un motivo con questo nome";
const NOT_FOUND_MESSAGE = "Motivo non trovato";

/** The reason a stop or a rejection cites: it must exist and be active. */
export async function requireActiveReason(
  tx: DbTransaction,
  id: string,
): Promise<string> {
  const reason = await tx.orm.public.Reason.where({ id })
    .select("id", "isActive")
    .first();

  if (!reason || !reason.isActive) {
    throw new UserError("Motivo non valido");
  }

  return reason.id;
}

async function assertReasonExists(id: string): Promise<void> {
  const reason = await db.orm.public.Reason.where({ id }).select("id").first();

  if (!reason) {
    throw new UserError(NOT_FOUND_MESSAGE);
  }
}

async function assertLabelFree(label: string, exceptId?: string) {
  const duplicate = await db.orm.public.Reason.where({ label })
    .with((q) => exceptId && q.where((r) => r.id.neq(exceptId)))
    .select("id")
    .first();

  if (duplicate) {
    throw new UserError(DUPLICATE_LABEL_MESSAGE);
  }
}

export async function createReason(
  data: ReasonFormData,
): Promise<{ reasonId: string }> {
  await assertLabelFree(data.label);

  const reason = await db.orm.public.Reason.create(data);
  return { reasonId: reason.id };
}

export async function updateReason(
  id: string,
  data: ReasonFormData,
): Promise<void> {
  await assertReasonExists(id);
  await assertLabelFree(data.label, id);

  await db.orm.public.Reason.where({ id }).updateFirst(data);
}

export async function deleteReason(id: string): Promise<void> {
  await assertReasonExists(id);

  await db.orm.public.Reason.where({ id }).deleteFirst();
}
