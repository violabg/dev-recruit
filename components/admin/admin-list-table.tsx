import type { Route } from "next";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableRowLink } from "@/components/ui/table-row-link";
import type { ReactNode } from "react";

export type AdminListColumn<T> = {
  header: string;
  cell: (row: T) => ReactNode;
  /** Right-aligned column, for numbers */
  alignRight?: boolean;
};

type AdminListTableProps<T> = {
  columns: AdminListColumn<T>[];
  rows: T[];
  hrefFor: (row: T) => Route;
  emptyText: string;
  /** Accessible label of the row link, built from the real name */
  labelFor?: (row: T) => string;
};

/**
 * The simple list of the admin area: one row per entity, the whole row
 * opening its detail page. An empty list is one muted line.
 */
export function AdminListTable<T>({
  columns,
  rows,
  hrefFor,
  emptyText,
  labelFor,
}: AdminListTableProps<T>) {
  if (rows.length === 0) {
    return <p className="text-muted-foreground text-sm">{emptyText}</p>;
  }

  return (
    <div className="border rounded-lg">
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((column) => (
              <TableHead
                key={column.header}
                className={column.alignRight ? "text-right" : undefined}
              >
                {column.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const href = hrefFor(row);
            return (
              <TableRow key={href} className="group">
                {columns.map((column, index) => (
                  <TableCell
                    key={column.header}
                    className={
                      index === 0
                        ? "relative font-medium"
                        : column.alignRight
                          ? "text-right tabular-nums"
                          : undefined
                    }
                  >
                    {index === 0 && (
                      <TableRowLink
                        href={href}
                        aria-label={
                          labelFor ? `Apri ${labelFor(row)}` : "Apri"
                        }
                      />
                    )}
                    {column.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
