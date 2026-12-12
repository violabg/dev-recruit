"use client";

import { useState } from "react";
import { useUrlParams } from "@/hooks/use-url-params";
import {
  Pagination,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationList,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import type { PageMeta } from "@/lib/data/pagination";
import { cn } from "cn";

/** The page meta every paginated read returns */
export type PaginationInfo = PageMeta;

type UrlPaginationProps = {
  pagination: PaginationInfo;
  className?: string;
  /** Number of page links to show around current page */
  siblingCount?: number;
  /** Show total count label */
  showCount?: boolean;
  /** Label for items (singular) */
  itemLabel?: string;
  /** Label for items (plural) */
  itemLabelPlural?: string;
};

/**
 * URL-synced pagination component backed by `@ui-sdk/react/pagination`.
 */
export function UrlPagination({
  pagination,
  className,
  siblingCount = 1,
  showCount = true,
  itemLabel = "elemento",
  itemLabelPlural = "elementi",
}: UrlPaginationProps) {
  const { hrefWith, setParams, isPending } = useUrlParams();
  const { currentPage, totalPages, totalCount } = pagination;

  const [page, setPage] = useState(currentPage);
  const [lastCurrentPage, setLastCurrentPage] = useState(currentPage);
  if (currentPage !== lastCurrentPage) {
    setLastCurrentPage(currentPage);
    setPage(currentPage);
  }

  if (totalPages <= 1) {
    return showCount && totalCount > 0 ? (
      <div className={cn("text-muted-foreground text-sm", className)}>
        {totalCount} {totalCount === 1 ? itemLabel : itemLabelPlural}
      </div>
    ) : null;
  }

  const createPageUrl = (nextPage: number) =>
    hrefWith(
      { page: String(nextPage) },
      { keepPage: true, defaults: { page: "1" } },
    );

  const navigateToPage = (nextPage: number) => {
    setPage(nextPage);
    setParams(
      { page: String(nextPage) },
      { keepPage: true, push: true, defaults: { page: "1" } },
    );
  };

  return (
    <div
      className={cn(
        "flex @2xl/page:flex-row flex-col justify-between items-center gap-4",
        className,
      )}
    >
      <Pagination
        page={page}
        pageCount={totalPages}
        siblings={siblingCount}
        disabled={isPending}
        getHref={createPageUrl}
        onPageChange={(nextPage, details) => {
          details.event?.preventDefault();
          navigateToPage(nextPage);
        }}
        className={cn(
          "flex flex-wrap items-center justify-between gap-4",
          isPending && "opacity-50",
        )}
      >
        {showCount && (
          <div className="flex items-center text-muted-foreground text-sm">
            {totalCount} {totalCount === 1 ? itemLabel : itemLabelPlural} •
            Pagina {page} di {totalPages}
          </div>
        )}
        <PaginationList>
          {({ items }) => (
            <>
              <PaginationItem>
                <PaginationPrevious />
              </PaginationItem>

              {items.map((item) => (
                <PaginationItem key={item}>
                  {typeof item === "number" ? (
                    <PaginationLink page={item} />
                  ) : (
                    <PaginationEllipsis />
                  )}
                </PaginationItem>
              ))}

              <PaginationItem>
                <PaginationNext />
              </PaginationItem>
            </>
          )}
        </PaginationList>
      </Pagination>
    </div>
  );
}
