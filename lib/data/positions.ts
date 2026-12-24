import { isPhasePrepared } from "@/lib/utils/phase-readiness";
import { db } from "@/lib/db";
import { containsPattern, countRows } from "@/lib/db-query";
import { logger } from "@/lib/services/logger";
import { CacheTags, entityTag } from "@/lib/utils/cache-utils";
import { cacheLife, cacheTag } from "next/cache";
import { cache } from "react";
import type { Position } from "@/lib/db-types";
import type { PositionStatus } from "../schemas";
import { preparationReadiness } from "./phase-readiness";
import type { PositionPhaseRow } from "./position-phases";
import { toPaging, pageMeta, type PageMeta } from "./pagination";

/** A position with its responsible (name joined: no users tag needed). */
export type PositionWithOwner = Position & {
  owner: { id: string; name: string };
};

export type PositionListItem = PositionWithOwner & {
  applicationsCount: number;
};

export type PaginatedPositions = PageMeta & {
  positions: PositionListItem[];
};

export const getPositions = async (params?: {
  search?: string;
  status?: PositionStatus | "all";
  /** Only the positions of this responsible ("Le mie") */
  ownerId?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedPositions> => {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.POSITIONS, CacheTags.CANDIDATES);

  const {
    search,
    status = "all",
    ownerId,
    page,
    pageSize,
  } = params ?? {};
  const filter = search?.trim();
  const paging = toPaging(page, pageSize);

  const matching = db.orm.public.Position.with(
    (q) => filter && q.where((p) => p.title.ilike(containsPattern(filter))),
  )
    .with((q) => status !== "all" && q.where({ status }))
    .with((q) => ownerId && q.where({ ownerId }));

  const [rawPositions, totalCount] = await Promise.all([
    matching
      .include("owner", (u) => u.select("id", "name"))
      .include("applications", (a) => a.count())
      .orderBy((p) => p.createdAt.desc())
      .offset(paging.skip)
      .limit(paging.take)
      .all(),
    countRows(matching),
  ]);

  const positions: PositionListItem[] = rawPositions.map(
    ({ applications, ...position }) => ({
      ...position,
      applicationsCount: applications,
    }),
  );

  return {
    positions,
    ...pageMeta(totalCount, paging),
  };
};

export const getPositionById = cache(
  async (positionId: string): Promise<PositionWithOwner | null> => {
    "use cache";
    cacheLife("hours");
    cacheTag(entityTag.position(positionId));
    return db.orm.public.Position.where({ id: positionId })
      .include("owner", (u) => u.select("id", "name"))
      .first();
  }
);

export type PositionWithPhases = Position & {
  phases: Pick<
    PositionPhaseRow,
    "id" | "positionId" | "name" | "type" | "order" | "isPrepared"
  >[];
};

/**
 * Returns all positions without pagination, each with its phases ordered by
 * order and their prepared state.
 * Use for dropdowns, static params, or other cases where you need the full list.
 */
export const getAllPositions = async (): Promise<PositionWithPhases[]> => {
  "use cache";
  cacheLife("hours");
  cacheTag(
    CacheTags.POSITIONS,
    CacheTags.POSITION_PHASES,
    CacheTags.PHASE_PREPARATIONS,
  );

  const positions = await db.orm.public.Position.include("phases", (p) =>
    p
      .select("id", "positionId", "name", "type", "order")
      .include("preparation", (p) => p.with(preparationReadiness))
      .orderBy((p) => p.order.asc()),
  )
    .orderBy((p) => p.createdAt.desc())
    .all();

  return positions.map((position) => {
    cacheTag(entityTag.position(position.id));

    const { phases, ...fields } = position;
    return {
      ...fields,
      phases: phases.map((phase) => ({
        id: phase.id,
        positionId: phase.positionId,
        name: phase.name,
        type: phase.type,
        order: phase.order,
        isPrepared: isPhasePrepared(phase.preparation),
      })),
    };
  });
};

/**
 * Returns the open positions with only id and title, for the lists where a
 * candidate can apply (public form, candidate form).
 * Sorted alphabetically by title.
 */
export const getOpenPositionsForSelect = cache(async () => {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.POSITIONS);

  return db.orm.public.Position.where({ status: "open" })
    .select("id", "title")
    .orderBy((p) => p.title.asc())
    .all();
});

/** The fields of a position a visitor sees on the public apply pages. */
const PUBLIC_POSITION_FIELDS = [
  "id",
  "title",
  "description",
  "experienceLevel",
  "contractType",
  "skills",
  "softSkills",
] as const;

export type PublicPosition = Pick<
  Position,
  (typeof PUBLIC_POSITION_FIELDS)[number]
>;

/**
 * Open positions with their public details, for the apply page
 * (/recruiting). Sorted alphabetically by title.
 */
export const getOpenPositionsForApply = cache(
  async (): Promise<PublicPosition[]> => {
    "use cache";
    cacheLife("hours");
    cacheTag(CacheTags.POSITIONS);

    return db.orm.public.Position.where({ status: "open" })
      .select(...PUBLIC_POSITION_FIELDS)
      .orderBy((p) => p.title.asc())
      .all();
  },
);

/**
 * A position for its own apply page (/recruiting/positions/[id]): the public
 * details plus the status, which decides whether it still accepts
 * applications. Null when it does not exist.
 */
export const getPublicPositionById = cache(
  async (
    positionId: string,
  ): Promise<(PublicPosition & { status: PositionStatus }) | null> => {
    "use cache";
    cacheLife("hours");
    cacheTag(entityTag.position(positionId));

    return db.orm.public.Position.where({ id: positionId })
      .select(...PUBLIC_POSITION_FIELDS, "status")
      .first();
  },
);

/**
 * Returns positions formatted for Base UI Select items prop.
 * Format: { value: string, label: string }[]
 * Sorted alphabetically by title.
 */
export const getPositionItemsForSelect = cache(async () => {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.POSITIONS);

  const positions = await db.orm.public.Position.select("id", "title")
    .orderBy((p) => p.title.asc())
    .all();

  return positions.map((position) => ({
    value: position.id,
    label: position.title,
  }));
});

/**
 * Cached filter options for exercise list page
 */
export const getPositionLevelsForSelect = cache(async () => {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.POSITIONS);
  try {
    const positions =
      await db.orm.public.Position.select("experienceLevel").all();

    const uniqueLevels = Array.from(
      new Set(
        positions
          .map((item) => item.experienceLevel)
          .filter((level): level is string => Boolean(level))
      )
    );

    return uniqueLevels;
  } catch (error) {
    logger.error("Failed to fetch filter options:", { error });
    return [];
  }
});
