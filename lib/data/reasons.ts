import prisma from "@/lib/prisma";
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

  return prisma.reason.findMany({
    orderBy: [{ order: "asc" }, { label: "asc" }],
    select: { id: true, label: true, order: true, isActive: true },
  });
}

/** The active reasons ordered, for a stop, a rejection or a triage scarto. */
export async function getActiveReasons(): Promise<
  { id: string; label: string }[]
> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.REASONS);

  return prisma.reason.findMany({
    where: { isActive: true },
    orderBy: [{ order: "asc" }, { label: "asc" }],
    select: { id: true, label: true },
  });
}

/**
 * One reason for its detail page, or null when missing.
 * Tagged reasons: invalidated by invalidateReasonCache after every change.
 */
export async function getReasonById(id: string): Promise<ReasonRow | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.REASONS, entityTag.reason(id));

  return prisma.reason.findUnique({
    where: { id },
    select: { id: true, label: true, order: true, isActive: true },
  });
}
