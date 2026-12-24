"use client";

import { PageError, type ErrorBoundaryProps } from "@/components/page-error";

/**
 * Error boundary for every dashboard section. A section can add its own
 * error.tsx (see exercises/) when it needs a more specific message.
 */
export default function DashboardError(props: ErrorBoundaryProps) {
  return (
    <PageError
      {...props}
      title="Si è verificato un errore"
      description="Non è stato possibile caricare questa pagina. Riprova o contatta il supporto se il problema persiste."
    />
  );
}
