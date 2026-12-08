import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import {
  isPhasePrepared,
  preparationReadinessSelect,
} from "@/lib/utils/phase-readiness";
import prisma from "@/lib/prisma";
import { logger } from "@/lib/services/logger";
import { CacheTags, entityTag } from "@/lib/utils/cache-utils";
import { cacheLife, cacheTag } from "next/cache";
import { cache } from "react";
import { Position, Prisma } from "../prisma/client";
import type { PositionStatus } from "../schemas";
import type { PositionPhaseRow } from "./position-phases";

/** A position with its responsible (name joined: no users tag needed). */
export type PositionWithOwner = Position & {
  owner: { id: string; name: string };
};

const ownerSelect = {
  owner: { select: { id: true, name: true } },
} satisfies Prisma.PositionInclude;

export type PaginatedPositions = {
  positions: PositionWithOwner[];
  totalCount: number;
  currentPage: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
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
  cacheTag(CacheTags.POSITIONS);

  const {
    search,
    status = "all",
    ownerId,
    page = 1,
    pageSize = DEFAULT_PAGE_SIZE,
  } = params ?? {};
  const filter = search?.trim();
  // Avoid Math.max() which calls .valueOf() and fails with temporary client references
  const normalizedPage = typeof page === "number" && page > 0 ? page : 1;
  const normalizedPageSize =
    typeof pageSize === "number" && pageSize > 0 ? pageSize : DEFAULT_PAGE_SIZE;

  const where: Prisma.PositionWhereInput = {};

  if (filter) {
    where.title = {
      contains: filter,
      mode: "insensitive",
    };
  }

  if (status !== "all") {
    where.status = status;
  }

  if (ownerId) {
    where.ownerId = ownerId;
  }

  const [positions, totalCount] = await Promise.all([
    prisma.position.findMany({
      where,
      include: ownerSelect,
      orderBy: { createdAt: "desc" },
      skip: (normalizedPage - 1) * normalizedPageSize,
      take: normalizedPageSize,
    }),
    prisma.position.count({ where }),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalCount / normalizedPageSize));

  return {
    positions,
    totalCount,
    currentPage: normalizedPage,
    totalPages,
    hasNextPage: normalizedPage < totalPages,
    hasPrevPage: normalizedPage > 1,
  };
};

export const getPositionById = cache(
  async (positionId: string): Promise<PositionWithOwner | null> => {
    "use cache";
    cacheLife("hours");
    cacheTag(CacheTags.POSITIONS, entityTag.position(positionId));
    return prisma.position.findFirst({
      where: {
        id: positionId,
      },
      include: ownerSelect,
    });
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

  const positions = await prisma.position.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      phases: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          positionId: true,
          name: true,
          type: true,
          order: true,
          preparation: preparationReadinessSelect,
        },
      },
    },
  });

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

  return prisma.position.findMany({
    where: { status: "open" },
    select: { id: true, title: true },
    orderBy: { title: "asc" },
  });
});

/** The fields of a position a visitor sees on the public apply pages. */
const publicPositionSelect = {
  id: true,
  title: true,
  description: true,
  experienceLevel: true,
  contractType: true,
  skills: true,
  softSkills: true,
} satisfies Prisma.PositionSelect;

export type PublicPosition = Prisma.PositionGetPayload<{
  select: typeof publicPositionSelect;
}>;

/**
 * Open positions with their public details, for the apply page
 * (/recruiting). Sorted alphabetically by title.
 */
export const getOpenPositionsForApply = cache(
  async (): Promise<PublicPosition[]> => {
    "use cache";
    cacheLife("hours");
    cacheTag(CacheTags.POSITIONS);

    return prisma.position.findMany({
      where: { status: "open" },
      select: publicPositionSelect,
      orderBy: { title: "asc" },
    });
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
    cacheTag(CacheTags.POSITIONS, entityTag.position(positionId));

    return prisma.position.findUnique({
      where: { id: positionId },
      select: { ...publicPositionSelect, status: true },
    });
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

  const positions = await prisma.position.findMany({
    select: { id: true, title: true },
    orderBy: { title: "asc" },
  });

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
    const positions = await prisma.position.findMany({
      where: {},
      select: { experienceLevel: true },
    });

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
