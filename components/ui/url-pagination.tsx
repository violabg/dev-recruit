"use client";

import { useUrlParams } from "@/hooks/use-url-params";

import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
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
 * URL-synced pagination component that preserves all existing query params.
 * Uses shadcn/ui pagination primitives with Next.js router integration.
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

  const { currentPage, totalPages, totalCount, hasNextPage, hasPrevPage } =
    pagination;

  // Don't render if there's only one page
  if (totalPages <= 1) {
    return showCount && totalCount > 0 ? (
      <div className={cn("text-muted-foreground text-sm", className)}>
        {totalCount} {totalCount === 1 ? itemLabel : itemLabelPlural}
      </div>
    ) : null;
  }

  const createPageUrl = (page: number) =>
    hrefWith({ page: String(page) }, { keepPage: true, defaults: { page: "1" } });

  const navigateToPage = (page: number) =>
    setParams(
      { page: String(page) },
      { keepPage: true, push: true, defaults: { page: "1" } },
    );

  // Generate page numbers to display
  const generatePageNumbers = () => {
    const pages: (number | "ellipsis")[] = [];
    const leftSiblingIndex = Math.max(currentPage - siblingCount, 1);
    const rightSiblingIndex = Math.min(currentPage + siblingCount, totalPages);

    const shouldShowLeftEllipsis = leftSiblingIndex > 2;
    const shouldShowRightEllipsis = rightSiblingIndex < totalPages - 1;

    if (!shouldShowLeftEllipsis && shouldShowRightEllipsis) {
      // Show first pages + ellipsis + last
      const leftRange = 1 + 2 * siblingCount;
      for (let i = 1; i <= Math.min(leftRange, totalPages); i++) {
        pages.push(i);
      }
      if (leftRange < totalPages - 1) {
        pages.push("ellipsis");
      }
      if (leftRange < totalPages) {
        pages.push(totalPages);
      }
    } else if (shouldShowLeftEllipsis && !shouldShowRightEllipsis) {
      // Show first + ellipsis + last pages
      pages.push(1);
      const rightRange = totalPages - 2 * siblingCount;
      if (rightRange > 2) {
        pages.push("ellipsis");
      }
      for (let i = Math.max(rightRange, 2); i <= totalPages; i++) {
        pages.push(i);
      }
    } else if (shouldShowLeftEllipsis && shouldShowRightEllipsis) {
      // Show first + ellipsis + middle + ellipsis + last
      pages.push(1);
      pages.push("ellipsis");
      for (let i = leftSiblingIndex; i <= rightSiblingIndex; i++) {
        pages.push(i);
      }
      pages.push("ellipsis");
      pages.push(totalPages);
    } else {
      // Show all pages
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    }

    return pages;
  };

  const pages = generatePageNumbers();

  return (
    <div
      className={cn(
        "flex @2xl/page:flex-row flex-col justify-between items-center gap-4",
        className
      )}
    >
      <Pagination className={cn(isPending && "opacity-50 pointer-events-none")}>
        {showCount && (
          <div className="flex items-center text-muted-foreground text-sm">
            {totalCount} {totalCount === 1 ? itemLabel : itemLabelPlural} •
            Pagina {currentPage} di {totalPages}
          </div>
        )}
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious
              href={hasPrevPage ? createPageUrl(currentPage - 1) : undefined}
              onClick={(e) => {
                e.preventDefault();
                if (hasPrevPage) navigateToPage(currentPage - 1);
              }}
              aria-disabled={!hasPrevPage}
              tabIndex={hasPrevPage ? undefined : -1}
              className={cn(!hasPrevPage && "pointer-events-none opacity-50")}
            />
          </PaginationItem>

          {pages.map((page, index) => (
            <PaginationItem key={`${page}-${index}`}>
              {page === "ellipsis" ? (
                <PaginationEllipsis />
              ) : (
                <PaginationLink
                  href={createPageUrl(page)}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToPage(page);
                  }}
                  isActive={page === currentPage}
                >
                  {page}
                </PaginationLink>
              )}
            </PaginationItem>
          ))}

          <PaginationItem>
            <PaginationNext
              href={hasNextPage ? createPageUrl(currentPage + 1) : undefined}
              onClick={(e) => {
                e.preventDefault();
                if (hasNextPage) navigateToPage(currentPage + 1);
              }}
              aria-disabled={!hasNextPage}
              tabIndex={hasNextPage ? undefined : -1}
              className={cn(!hasNextPage && "pointer-events-none opacity-50")}
            />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
}
