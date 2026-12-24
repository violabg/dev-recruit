import { db } from "@/lib/db";
import { CacheTags, entityTag } from "@/lib/utils/cache-utils";
import { cacheLife, cacheTag } from "next/cache";

export type ReasonRow = {
  id: string;
  label: string;
  order: number;
  isActive: boolean;
};

/**
 * Every reason ordered by position and label: the admin list and the options
 * of a stop or a rejection. Tagged reasons: invalidated by
 * invalidateReasonCache after every change.
 */
export async function getReasons(): Promise<ReasonRow[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.REASONS);

  return db.orm.public.Reason.select("id", "label", "order", "isActive")
    .orderBy([(r) => r.order.asc(), (r) => r.label.asc()])
    .all();
}

/** The active reasons ordered, for a stop, a rejection or a triage scarto. */
export async function getActiveReasons(): Promise<
  { id: string; label: string }[]
> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.REASONS);

  return db.orm.public.Reason.where({ isActive: true })
    .select("id", "label")
    .orderBy([(r) => r.order.asc(), (r) => r.label.asc()])
    .all();
}

/**
 * One reason for its detail page, or null when missing.
 * Tagged reasons: invalidated by invalidateReasonCache after every change.
 */
export async function getReasonById(id: string): Promise<ReasonRow | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(entityTag.reason(id));

  return db.orm.public.Reason.where({ id })
    .select("id", "label", "order", "isActive")
    .first();
}
