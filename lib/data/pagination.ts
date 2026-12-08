import { DEFAULT_PAGE_SIZE } from "@/lib/constants";

/**
 * Pagination shared by every paginated read of the data layer and by the
 * pages that read `?page=` from the URL.
 */

/** The page a read asks for, normalized, with its Prisma skip/take */
export type Paging = {
  page: number;
  pageSize: number;
  skip: number;
  take: number;
};

/** What every paginated read returns next to its rows */
export type PageMeta = {
  totalCount: number;
  currentPage: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
};

const positive = (value: unknown): number | undefined =>
  // No Math.max(): it calls .valueOf(), which fails on temporary client references
  typeof value === "number" && value > 0 ? value : undefined;

/** Normalize a requested page and page size (1 and DEFAULT_PAGE_SIZE by default) */
export function toPaging(page?: unknown, pageSize?: unknown): Paging {
  const normalizedPage = positive(page) ?? 1;
  const normalizedPageSize = positive(pageSize) ?? DEFAULT_PAGE_SIZE;
  return {
    page: normalizedPage,
    pageSize: normalizedPageSize,
    skip: (normalizedPage - 1) * normalizedPageSize,
    take: normalizedPageSize,
  };
}

/** Page counts and flags of a read that found `totalCount` rows */
export function pageMeta(totalCount: number, paging: Paging): PageMeta {
  const totalPages =
    totalCount > 0 ? Math.ceil(totalCount / paging.pageSize) : 1;
  return {
    totalCount,
    currentPage: paging.page,
    totalPages,
    hasNextPage: paging.page < totalPages,
    hasPrevPage: paging.page > 1,
  };
}

/** The `?page=` search param of a page, as a page number (1 when missing or invalid) */
export function parsePageParam(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  return Math.max(1, Math.floor(Number(raw)) || 1);
}

/**
 * One page of rows already in memory; a page past the end shows the last one.
 */
export function paginate<T>(
  items: readonly T[],
  page: number,
  pageSize = DEFAULT_PAGE_SIZE,
): PageMeta & { rows: T[] } {
  const lastPage = Math.max(1, Math.ceil(items.length / pageSize));
  const paging = toPaging(Math.min(page, lastPage), pageSize);
  return {
    rows: items.slice(paging.skip, paging.skip + paging.take),
    ...pageMeta(items.length, paging),
  };
}
