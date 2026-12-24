"use client";

import { DemoResetButton } from "@/components/demo/demo-reset-button";
import { Button } from "@/components/ui/button";
import type { HrDemoHealth } from "@/lib/demo/walkthrough";
import { AlertTriangle, CheckCircle2 } from "lucide-react";

/** The state of the demo data: ready, changed by this run, or left over from another */
export function DemoHealthBanner({
  health,
  startedClean,
  dismissed,
  isResetting,
  isNavigating,
  onReset,
  onDismiss,
  onShowDetails,
}: {
  health: HrDemoHealth;
  /** The data was clean when this run began */
  startedClean: boolean;
  dismissed: boolean;
  isResetting: boolean;
  isNavigating: boolean;
  onReset: () => void;
  onDismiss: () => void;
  onShowDetails: () => void;
}) {
  if (
    health.state === "missing" ||
    (health.state === "dirty" && !startedClean && !dismissed)
  ) {
    return (
      <section
        role="alert"
        aria-label="Stato dati demo"
        className="rounded-xl border border-warning/50 bg-warning/10 p-3.5 text-sm"
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0 text-warning"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold text-foreground">
              {health.state === "missing"
                ? "Scenario Demo HR da aggiornare"
                : "Dati demo modificati da una prova precedente"}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {health.state === "missing"
                ? "Carica o ripristina lo scenario per avere tutte e 4 le posizioni demo (inclusa la bozza del Cap. 1)."
                : "Ripristina prima di una nuova presentazione, oppure continua con i dati attuali."}
            </p>
            {health.reasons.length > 0 && (
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-foreground/90">
                {health.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            )}
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <DemoResetButton
                isResetting={isResetting}
                isNavigating={isNavigating}
                size="sm"
                onClick={onReset}
              >
                {health.state === "missing"
                  ? "Carica scenario demo"
                  : "Ripristina prima di iniziare"}
              </DemoResetButton>
              {health.state === "dirty" && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isResetting || isNavigating}
                  onClick={onDismiss}
                >
                  Continua comunque
                </Button>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (health.state === "clean") {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-success/30 bg-success/10 px-3 py-2 text-xs text-foreground">
        <CheckCircle2
          className="size-4 shrink-0 text-success"
          aria-hidden="true"
        />
        <span>
          <strong>Dati pronti</strong> · puoi iniziare da qualsiasi capitolo in
          autonomia.
        </span>
      </div>
    );
  }

  if (startedClean) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-foreground">
        <div className="flex items-center gap-2">
          <CheckCircle2
            className="size-3.5 shrink-0 text-primary"
            aria-hidden="true"
          />
          <span>
            <strong>Demo in corso</strong> · usa Ripristina per tornare allo
            stato iniziale.
          </span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 text-xs"
          onClick={onShowDetails}
        >
          Dettagli
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-foreground">
      <div className="flex items-center gap-2">
        <AlertTriangle
          className="size-3.5 shrink-0 text-warning"
          aria-hidden="true"
        />
        <span>
          Dati modificati ({health.reasons.length}{" "}
          {health.reasons.length === 1 ? "differenza" : "differenze"}).
        </span>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-7 text-xs"
        onClick={onShowDetails}
      >
        Dettagli
      </Button>
    </div>
  );
}
