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

import { db } from "@/lib/db";
import type { ReferenceDataFormData } from "@/lib/schemas/reference-data";
import { assertActorEnabled, type Actor } from "./actor";
import { UserError } from "./user-error";
import { assertAdmin } from "./access";
import { classifyLabel, type UnconfirmedLabel } from "../utils/reference-labels";

const NOT_FOUND_MESSAGE = "Elemento non trovato";
const duplicateMessage = (label: string) => `«${label}» è già nell'elenco`;

async function labelsOf(category: string, exceptId?: string) {
  const items = await db.orm.public.ReferenceData.where({ category })
    .with((q) => exceptId && q.where((r) => r.id.neq(exceptId)))
    .select("label")
    .orderBy((r) => r.order.asc())
    .all();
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
  await assertActorEnabled(db, actor);
  const label = data.label.trim();
  const match = classifyLabel(label, await labelsOf(data.category));
  if (match.kind === "duplicate") throw new UserError(duplicateMessage(match.label));
  if ((match.kind === "alias" || match.kind === "similar") && !confirmed) {
    return { category: data.category, unconfirmed: { kind: match.kind, label: match.label } };
  }

  await db.orm.public.ReferenceData.create({ ...data, label });
  return { category: data.category };
}

export async function updateReferenceData(
  actor: Actor,
  id: string,
  data: Partial<ReferenceDataFormData>,
) {
  await assertAdmin(db, actor);
  if (data.label !== undefined) {
    const current = await db.orm.public.ReferenceData.where({ id }).select("category").first();
    if (!current) throw new UserError(NOT_FOUND_MESSAGE);
    const match = classifyLabel(data.label.trim(), await labelsOf(data.category ?? current.category, id));
    if (match.kind === "duplicate") throw new UserError(duplicateMessage(match.label));
  }
  const item = await db.orm.public.ReferenceData.where({ id })
    .select("category")
    .updateFirst(data.label === undefined ? data : { ...data, label: data.label.trim() });
  if (!item) throw new UserError(NOT_FOUND_MESSAGE);
  return item.category;
}

export async function deleteReferenceData(actor: Actor, id: string) {
  await assertAdmin(db, actor);
  const item = await db.orm.public.ReferenceData.where({ id }).select("category").deleteFirst();
  if (!item) throw new UserError(NOT_FOUND_MESSAGE);
  return item.category;
}

/** The items of a category in the given order */
export async function reorderReferenceData(actor: Actor, itemIds: string[]) {
  await assertAdmin(db, actor);
  await db.transaction(async (tx) => {
    for (const [order, id] of itemIds.entries()) {
      const item = await tx.orm.public.ReferenceData.where({ id }).select("id").updateFirst({ order });
      if (!item) throw new UserError(NOT_FOUND_MESSAGE);
    }
  });
}
