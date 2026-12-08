import { Prisma } from "@/lib/prisma/client";
import { CacheTags, entityTag } from "@/lib/utils/cache-utils";
import { cacheLife, cacheTag } from "next/cache";
import prisma from "../prisma";
import { toPaging, pageMeta, type PageMeta } from "./pagination";

// Re-export Prisma Preset type for consumers
export type Preset = Prisma.PresetModel;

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

  const where: Prisma.PresetWhereInput = searchTerm
    ? {
        OR: [
          { name: { contains: searchTerm, mode: "insensitive" } },
          { label: { contains: searchTerm, mode: "insensitive" } },
          { tags: { has: searchTerm } },
        ],
      }
    : {};

  const [presets, totalCount] = await Promise.all([
    prisma.preset.findMany({
      where,
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      skip: paging.skip,
      take: paging.take,
    }),
    prisma.preset.count({ where }),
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
  cacheTag(CacheTags.PRESETS, entityTag.preset(presetId));

  return prisma.preset.findUnique({
    where: { id: presetId },
  });
}

/**
 * Returns last N preset IDs for generateStaticParams.
 * Used to pre-render most recent preset detail pages at build time.
 */
export async function getRecentPresetIds(limit = 100): Promise<string[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CacheTags.PRESETS);

  const presets = await prisma.preset.findMany({
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    take: limit,
    select: { id: true },
  });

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

  return prisma.preset.findMany({
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });
}
