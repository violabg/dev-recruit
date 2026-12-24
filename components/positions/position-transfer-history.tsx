import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PositionTransferRow } from "@/lib/data/history";
import { formatDateTime } from "@/lib/utils/dates";
import { ArrowRight } from "lucide-react";

/** History of changes to a position's responsible, newest first. */
export function PositionTransferHistory({
  transfers,
}: {
  transfers: PositionTransferRow[];
}) {
  if (transfers.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Storico trasferimenti</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col divide-y text-sm">
          {transfers.map((transfer) => (
            <li
              key={transfer.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
            >
              <span className="flex items-center gap-1.5 font-medium">
                <span>{transfer.fromName}</span>
                <ArrowRight className="size-3.5 text-muted-foreground" />
                <span>{transfer.toName}</span>
              </span>
              <span className="text-muted-foreground text-xs">
                da {transfer.authorName} ·{" "}
                {formatDateTime(transfer.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
