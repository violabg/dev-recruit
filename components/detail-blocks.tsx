import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/**
 * Building blocks shared by the read-only detail pages of the dashboard:
 * facts strip, summary numbers, chapter headers and block labels.
 * Server-safe: no hooks.
 */

/** Small label that separates a block's name from its content. */
export function BlockLabel({ children }: { children: ReactNode }) {
  return (
    <span className="font-semibold text-muted-foreground text-xs">
      {children}
    </span>
  );
}

/** One fact with its icon: label above, value below. */
export function Fact({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 min-w-0">
      <span className="flex justify-center items-center bg-primary/10 rounded-md size-8 shrink-0 text-primary">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="flex flex-col gap-0.5 min-w-0">
        <span className="text-muted-foreground text-xs">{label}</span>
        <div className="font-medium text-sm">{children}</div>
      </div>
    </div>
  );
}

/** Card holding a row of facts: two per row, four on wide screens. */
export function FactStrip({ children }: { children: ReactNode }) {
  return (
    <Card size="sm">
      <CardContent className="gap-4 grid @2xl/page:grid-cols-2 @7xl/page:grid-cols-4">
        {children}
      </CardContent>
    </Card>
  );
}

/** Loading state of a FactStrip with the same labels. */
export function FactStripSkeleton({ labels }: { labels: string[] }) {
  return (
    <Card size="sm">
      <CardContent className="gap-4 grid @2xl/page:grid-cols-2 @7xl/page:grid-cols-4">
        {labels.map((label) => (
          <div key={label} className="flex items-start gap-3">
            <Skeleton className="rounded-md size-8 shrink-0" />
            <div className="flex flex-col gap-1">
              <span className="text-muted-foreground text-xs">{label}</span>
              <Skeleton className="w-28 h-4" />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
