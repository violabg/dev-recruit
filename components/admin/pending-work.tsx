import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableRowLink } from "@/components/ui/table-row-link";
import type { PendingWorkRow } from "@/lib/data/applications";
import { formatOptional } from "@/lib/utils/dates";
import { ChevronRight } from "lucide-react";

/**
 * Admin overview: everything waiting for someone, with who has to act. Each
 * row opens the page where the work is done.
 */
export function PendingWork({ rows }: { rows: PendingWorkRow[] }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="font-semibold text-heading text-sm">
          Lavoro in attesa ({rows.length})
        </h2>
        <p className="text-muted-foreground text-sm">
          Cosa aspetta qualcuno, su tutte le posizioni: chi deve agire e su
          cosa.
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">Niente in attesa.</p>
      ) : (
        <div className="border rounded-md">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tocca a</TableHead>
                <TableHead>Cosa</TableHead>
                <TableHead>Candidato</TableHead>
                <TableHead>Posizione</TableHead>
                <TableHead>Da quando</TableHead>
                <TableHead className="w-8" aria-label="Apri" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.key} className="group">
                  <TableCell className="relative font-medium">
                    <TableRowLink href={row.href} />
                    {row.who}
                  </TableCell>
                  <TableCell>{row.action}</TableCell>
                  <TableCell>{row.candidateName}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {row.positionTitle}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatOptional(row.since)}
                  </TableCell>
                  <TableCell className="text-right">
                    <ChevronRight
                      aria-hidden
                      className="inline size-4 text-muted-foreground group-hover:text-foreground transition-colors"
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}
