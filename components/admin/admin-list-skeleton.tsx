import {
  FilterBarSkeleton,
  PageHeaderSkeleton,
  PaginationSkeleton,
  TableSkeleton,
} from "@/components/skeletons";

/**
 * Suspense fallback of an admin list: header, search bar, table and
 * pagination, with the column headers of the page it mirrors.
 */
export function AdminListSkeleton({
  title,
  section,
  description,
  columns,
  search = true,
}: {
  title: string;
  /** Label of the section, the only breadcrumb */
  section: string;
  description?: string;
  columns: string[];
  /** The list has a search box */
  search?: boolean;
}) {
  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeaderSkeleton
        title={title}
        description={description}
        breadcrumbs={[section]}
      />
      {search && <FilterBarSkeleton />}
      <TableSkeleton
        className="rounded-lg"
        rows={5}
        columns={columns.map((header) => ({ header }))}
      />
      <PaginationSkeleton />
    </div>
  );
}
