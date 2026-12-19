"use client";

import { Button } from "@/components/ui/button";
import { AlertCircle, RefreshCw } from "lucide-react";
import { catchError, type ErrorInfo } from "next/error";
import { useTransition } from "react";

function SectionError(
  { title }: { title: string },
  { error, retry }: ErrorInfo,
) {
  const [isPending, startTransition] = useTransition();
  const digest =
    error instanceof Error && "digest" in error ? String(error.digest) : null;

  return (
    <div
      role="alert"
      className="flex flex-wrap justify-between items-center gap-3 bg-card p-4 border rounded-xl text-sm"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 size-4 text-destructive shrink-0" />
        <div>
          <p className="font-medium">{title}</p>
          <p className="text-muted-foreground">
            Il resto della pagina funziona. Riprova o contatta il supporto se il
            problema persiste.
          </p>
          {digest && (
            <p className="mt-1 font-mono text-muted-foreground text-xs">
              Codice errore: {digest}
            </p>
          )}
        </div>
      </div>
      <Button
        size="sm"
        variant="outline"
        loading={isPending}
        onClick={() => startTransition(() => retry())}
      >
        {!isPending && <RefreshCw className="mr-1 size-4" />}
        Riprova
      </Button>
    </div>
  );
}

/**
 * Keeps the error of one section inside that section, with its own "Riprova":
 * the rest of the page stays usable. Put it around the `<Suspense>` of a
 * section that can fail alone; the `error.tsx` of the route covers the rest.
 */
export const SectionErrorBoundary = catchError(SectionError);
