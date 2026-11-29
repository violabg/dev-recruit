import prisma from "@/lib/prisma";
import type { PhaseType } from "@/lib/prisma/client";
import { CacheTags, entityTag } from "@/lib/utils/cache-utils";
import { cacheLife, cacheTag } from "next/cache";

export type PathTemplateRow = {
  id: string;
  name: string;
  description: string | null;
  phases: { id: string; name: string; type: PhaseType; order: number }[];
};

/**
 * Every path template with its ordered phases: the admin list and the source
 * of a new position's path. Tagged path templates: invalidated by
 * invalidatePathTemplateCache after every change.
 */
export async function getPathTemplates(): Promise<PathTemplateRow[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.PATH_TEMPLATES);

  return prisma.pathTemplate.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      description: true,
      phases: {
        orderBy: { order: "asc" },
        select: { id: true, name: true, type: true, order: true },
      },
    },
  });
}

/**
 * One path template with its ordered phases, or null when missing.
 * Tagged path templates: invalidated by invalidatePathTemplateCache after
 * every change.
 */
export async function getPathTemplateById(
  id: string,
): Promise<PathTemplateRow | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.PATH_TEMPLATES, entityTag.pathTemplate(id));

  return prisma.pathTemplate.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      description: true,
      phases: {
        orderBy: { order: "asc" },
        select: { id: true, name: true, type: true, order: true },
      },
    },
  });
}
