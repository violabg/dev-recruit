import { sectionTrail } from "@/components/breadcrumbs";
import type { Section } from "@/components/dashboard/sections";
import PageHeader from "@/components/page-header";
import { UrlPagination } from "@/components/ui/url-pagination";
import { UrlSearchBar } from "@/components/url-filters";
import { requireAdminPage } from "@/lib/auth-server";
import { parsePageParam, type PageMeta } from "@/lib/data/pagination";
import type { Route } from "next";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { AdminListSkeleton } from "./admin-list-skeleton";
import { AdminListTable, type AdminListColumn } from "./admin-list-table";

/** What the URL asks of an admin list */
export type AdminListQuery = { search?: string; page: number };

export type AdminListSearchParams = Promise<{ search?: string; page?: string }>;

/**
 * One admin list, defined once: its read, header, search box, columns and
 * texts. The page and its Suspense skeleton both read it, so the skeleton
 * always mirrors the real page.
 */
export type AdminList<T> = {
  title: string;
  description: string;
  section: Section;
  /** Reads the rows, after the administrator check */
  load: (
    query: AdminListQuery,
  ) => Promise<{ rows: T[]; pagination?: PageMeta }>;
  columns: AdminListColumn<T>[];
  hrefFor: (row: T) => Route;
  /** Real name of a row, for the accessible label of its link */
  labelFor: (row: T) => string;
  emptyText: string;
  /** Placeholder of the search box; no search box when missing */
  search?: string;
  /** Singular and plural name of a row, for the count of a paginated list */
  itemLabels?: [singular: string, plural: string];
};

/** Typed definition of an admin list (infers the row type from `load`) */
export const defineAdminList = <T,>(list: AdminList<T>) => list;

type AdminListPageProps<T> = {
  list: AdminList<T>;
  /** Missing on a list without search and pages */
  searchParams?: AdminListSearchParams;
  actions?: ReactNode;
};

/** The whole page of an admin list, administrators only */
export function AdminListPage<T>(props: AdminListPageProps<T>) {
  const { list } = props;
  return (
    <Suspense
      fallback={
        <AdminListSkeleton
          title={list.title}
          section={list.section.label}
          description={list.description}
          columns={list.columns.map((column) => column.header)}
          search={Boolean(list.search)}
        />
      }
    >
      <AdminListContent {...props} />
    </Suspense>
  );
}

async function AdminListContent<T>({
  list,
  searchParams,
  actions,
}: AdminListPageProps<T>) {
  const params = await searchParams;
  await connection();
  await requireAdminPage();

  const { rows, pagination } = await list.load({
    search: params?.search?.trim(),
    page: parsePageParam(params?.page),
  });

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title={list.title}
        description={list.description}
        breadcrumbs={sectionTrail(list.section)}
        actionBtns={actions}
      />
      {list.search && <UrlSearchBar placeholder={list.search} />}
      <AdminListTable
        rows={rows}
        hrefFor={list.hrefFor}
        labelFor={list.labelFor}
        emptyText={list.emptyText}
        columns={list.columns}
      />
      {pagination && (
        <UrlPagination
          pagination={pagination}
          itemLabel={list.itemLabels?.[0]}
          itemLabelPlural={list.itemLabels?.[1]}
        />
      )}
    </div>
  );
}
