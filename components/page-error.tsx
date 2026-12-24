"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AlertCircle, RefreshCw } from "lucide-react";

/** The props Next passes to an error.tsx */
export type ErrorBoundaryProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

/** Card of a page that failed to load, with the error code and a retry. */
export function PageError({
  title,
  description,
  error,
  reset,
}: ErrorBoundaryProps & { title: string; description: string }) {
  return (
    <Card>
      <CardContent className="flex flex-col justify-center items-center py-12">
        <div className="flex flex-col items-center max-w-md text-center">
          <div className="flex justify-center items-center bg-destructive/10 mb-4 rounded-full size-12">
            <AlertCircle className="size-6 text-destructive" />
          </div>
          <h2 className="mb-2 font-semibold text-lg">{title}</h2>
          <p className="mb-6 text-muted-foreground text-sm">{description}</p>
          {error.digest && (
            <p className="mb-4 font-mono text-muted-foreground text-xs">
              Codice errore: {error.digest}
            </p>
          )}
          <Button onClick={reset} size="sm">
            <RefreshCw className="mr-2 size-4" />
            Riprova
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
