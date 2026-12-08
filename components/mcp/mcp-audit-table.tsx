import { formatTimestamp } from "@/lib/utils/dates";
import { getMcpAuditStatusPresentation } from "@/lib/presentation/mcp";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { UrlPagination } from "@/components/ui/url-pagination";
import type { PageMeta } from "@/lib/data/pagination";
import type { McpAuditRow } from "@/lib/data/mcp-admin";
import { cn } from "cn";

const BADGE_CLASS = "rounded-full px-2 py-1 text-xs font-medium";

/** The MCP audit log, newest first, paginated through the URL. */
export function McpAuditTable({
  data,
}: {
  data: PageMeta & { rows: McpAuditRow[] };
}) {

  return (
    <div className="flex flex-col gap-4">
      {data.rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">Nessuna chiamata registrata</p>
      ) : (
        <div className="border rounded-lg">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Utente</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Strumento</TableHead>
                <TableHead>Esito</TableHead>
                <TableHead>Riepilogo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.rows.map((row) => {
                const status = getMcpAuditStatusPresentation(row.status);
                return (
                  <TableRow key={row.id}>
                    <TableCell className="whitespace-nowrap">
                      {formatTimestamp(row.createdAt)}
                    </TableCell>
                    <TableCell>{row.user?.name ?? "—"}</TableCell>
                    <TableCell className="font-mono text-xs">{row.clientId ?? "—"}</TableCell>
                    <TableCell className="font-mono text-xs">{row.tool}</TableCell>
                    <TableCell>
                      <span className={cn(BADGE_CLASS, status.badge)}>{status.label}</span>
                    </TableCell>
                    <TableCell className="max-w-md text-muted-foreground text-sm truncate">
                      {row.summary}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      <UrlPagination
        pagination={data}
        itemLabel="chiamata"
        itemLabelPlural="chiamate"
      />
    </div>
  );
}
