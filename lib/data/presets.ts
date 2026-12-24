import { or } from "@prisma/orm-postgres/orm-client";
import type { Preset } from "@/lib/db-types";
import { CacheTags, entityTag } from "@/lib/utils/cache-utils";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { containsPattern, countRows } from "@/lib/db-query";
import { toPaging, pageMeta, type PageMeta } from "./pagination";

export type { Preset };

/** The default presets first, then the newest */
const defaultFirst = db.orm.public.Preset.fragment((presets) =>
  presets.orderBy([
    (p, { fns }) => fns.raw`${p.isDefault}::int`.returns("pg/int4@1").desc(),
    (p) => p.createdAt.desc(),
  ]),
);

export type PaginatedPresets = PageMeta & {
  presets: Preset[];
};

export type PresetsFilterParams = {
  search?: string;
  page?: number;
  pageSize?: number;
};

/**
 * Fetch paginated and filtered presets with caching
 * Cache is invalidated via invalidatePresetCache after mutations
 */
export async function getPresetsData(
  params?: PresetsFilterParams,
): Promise<PaginatedPresets> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CacheTags.PRESETS);

  const { search, page, pageSize } = params ?? {};
  const paging = toPaging(page, pageSize);
  const searchTerm = search?.trim();

  const matching = db.orm.public.Preset.with(
    (q) =>
      searchTerm &&
      q.where((p, { fns }) =>
        or(
          p.name.ilike(containsPattern(searchTerm)),
          p.label.ilike(containsPattern(searchTerm)),
          fns.raw`${searchTerm} = ANY(${p.tags})`.returns("pg/bool@1"),
        ),
      ),
  );

  const [presets, totalCount] = await Promise.all([
    matching.with(defaultFirst).offset(paging.skip).limit(paging.take).all(),
    countRows(matching),
  ]);

  return {
    presets,
    ...pageMeta(totalCount, paging),
  };
}

/**
 * Fetch a single preset by ID with granular caching
 * Cache is invalidated granularly via invalidatePresetCache(presetId) after
 * mutations
 */
export async function getPresetData(presetId: string): Promise<Preset | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(entityTag.preset(presetId));

  return db.orm.public.Preset.where({ id: presetId }).first();
}

/**
 * Returns last N preset IDs for generateStaticParams.
 * Used to pre-render most recent preset detail pages at build time.
 */
export async function getRecentPresetIds(limit = 100): Promise<string[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CacheTags.PRESETS);

  const presets = await db.orm.public.Preset.with(defaultFirst)
    .select("id")
    .limit(limit)
    .all();

  return presets.map((p) => p.id);
}

/**
 * All presets (unpaginated) for the exercise editor's "Smart Question Presets".
 *
 * Started (not awaited) by server pages and passed to the client editor as a
 * promise, then unwrapped with `use()` inside a Suspense boundary. This keeps
 * the list in the cached server render instead of a client-side fetch on every
 * mount. Invalidated via invalidatePresetCache in preset mutations.
 */
export async function getAllPresets(): Promise<Preset[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.PRESETS);

  return db.orm.public.Preset.with(defaultFirst).all();
}
