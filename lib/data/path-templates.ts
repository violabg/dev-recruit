import { db } from "@/lib/db";
import type { PhaseType } from "@/lib/db-types";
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

  return db.orm.public.PathTemplate.select("id", "name", "description")
    .include("phases", (p) =>
      p.select("id", "name", "type", "order").orderBy((p) => p.order.asc()),
    )
    .orderBy((p) => p.name.asc())
    .all();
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
  cacheTag(entityTag.pathTemplate(id));

  return db.orm.public.PathTemplate.where({ id })
    .select("id", "name", "description")
    .include("phases", (p) =>
      p.select("id", "name", "type", "order").orderBy((p) => p.order.asc()),
    )
    .first();
}
