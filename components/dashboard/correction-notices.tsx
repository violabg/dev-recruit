"use client";

import { toast } from "@/components/ui/toast";
import { useAction } from "@/hooks/use-action";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { markCorrectionSeenAction } from "@/lib/actions/history";
import type { CorrectionNotice } from "@/lib/data/history";
import { CORRECTION_ACTION_LABEL } from "@/lib/presentation/history";
import { routes } from "@/lib/routes";
import { formatDateTime } from "@/lib/utils/dates";
import { Check, Loader2, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

/**
 * Notices shown to the position's responsible in "Le mie azioni" whenever an
 * administrator corrected one of their applications. Each stays until the
 * responsible marks it as seen ("Visto").
 */
export function CorrectionNotices({
  notices,
}: {
  notices: CorrectionNotice[];
}) {
  const { run, isPending } = useAction();
  const [pendingId, setPendingId] = useState<string | null>(null);

  if (notices.length === 0) return null;

  const markSeen = (id: string) => {
    setPendingId(id);
    void run(() => markCorrectionSeenAction(id), {
      success: "Avviso segnato come visto",
      onSuccess: () => setPendingId(null),
      onError: (message) => {
        setPendingId(null);
        toast.error(message);
      },
    });
  };

  return (
    <Card className="border-amber-500/40 bg-amber-500/5">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldAlert className="size-4 text-amber-600 dark:text-amber-400" />
          Correzioni dell&apos;amministratore
          <Badge variant="secondary">{notices.length}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col divide-y">
          {notices.map((notice) => {
            const busy = isPending && pendingId === notice.id;
            return (
              <li
                key={notice.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="flex flex-col gap-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">
                      {CORRECTION_ACTION_LABEL[notice.action] ?? notice.action}
                    </span>
                    <span className="text-muted-foreground">
                      {notice.candidateName || "Candidatura"} ·{" "}
                      {notice.positionTitle}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Motivo: {notice.reason} · {notice.authorName} ·{" "}
                    {formatDateTime(notice.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    href={routes.application(notice.applicationId)}
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    Apri
                  </Link>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={isPending}
                    onClick={() => markSeen(notice.id)}
                  >
                    {busy ? (
                      <Loader2 className="mr-1 size-4 animate-spin" />
                    ) : (
                      <Check className="mr-1 size-4" />
                    )}
                    Visto
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
