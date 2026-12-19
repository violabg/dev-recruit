import { sectionTrail } from "@/components/breadcrumbs";
import type { Section } from "@/components/dashboard/sections";
import PageHeader from "@/components/page-header";
import { UrlSearchBar } from "@/components/url-filters";
import type { ReactNode } from "react";
import { AdminListSkeleton } from "./admin-list-skeleton";
import type { AdminListColumn } from "./admin-list-table";

/**
 * One admin list, defined once: the page header, the search box and the
 * table columns. The page and its Suspense skeleton both read it, so the
 * skeleton always mirrors the real page.
 */
export type AdminList<T> = {
  title: string;
  description: string;
  section: Section;
  columns: AdminListColumn<T>[];
  /** Placeholder of the search box; no search box when missing */
  search?: string;
};

/** Typed definition of an admin list (infers the row type of the columns) */
export const defineAdminList = <T,>(list: AdminList<T>) => list;

/** The header band and search box of an admin list */
export function AdminListHeader<T>({
  list,
  actions,
}: {
  list: AdminList<T>;
  actions?: ReactNode;
}) {
  return (
    <>
      <PageHeader
        title={list.title}
        description={list.description}
        breadcrumbs={sectionTrail(list.section)}
        actionBtns={actions}
      />
      {list.search && <UrlSearchBar placeholder={list.search} />}
    </>
  );
}

/** Suspense fallback of an admin list, from its definition */
export function AdminListFallback<T>({ list }: { list: AdminList<T> }) {
  return (
    <AdminListSkeleton
      title={list.title}
      section={list.section.label}
      description={list.description}
      columns={list.columns.map((column) => column.header)}
      search={Boolean(list.search)}
    />
  );
}
