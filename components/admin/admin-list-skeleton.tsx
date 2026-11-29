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
  description,
  columns,
}: {
  title: string;
  description?: string;
  columns: string[];
}) {
  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeaderSkeleton title={title} description={description} />
      <FilterBarSkeleton selects={0} />
      <TableSkeleton
        className="rounded-lg"
        rows={5}
        columns={columns.map((header) => ({ header }))}
      />
      <PaginationSkeleton />
    </div>
  );
}
