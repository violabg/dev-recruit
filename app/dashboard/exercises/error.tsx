"use client";

import { PageError, type ErrorBoundaryProps } from "@/components/page-error";
import { PAGE_TITLE_CLASS } from "@/components/page-header";

export default function ExercisesError(props: ErrorBoundaryProps) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className={PAGE_TITLE_CLASS}>Esercizi</h1>
        <p className="text-muted-foreground">
          Gestisci gli esercizi per le tue posizioni aperte
        </p>
      </div>
      <PageError
        {...props}
        title="Errore nel caricamento degli esercizi"
        description="Si è verificato un errore durante il caricamento della pagina. Riprova o contatta il supporto se il problema persiste."
      />
    </div>
  );
}
