"use client";

import { PhaseEditDialog } from "@/components/positions/phase-edit-dialog";
import { PHASE_TYPE_LABEL } from "@/lib/presentation/phase";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CorrectionConfirm } from "@/components/admin/correction-confirm";
import {
  adminDeletePositionPhaseAction,
  adminUpdatePositionPhaseAction,
} from "@/lib/actions/admin/entities";
import type { PositionPhaseRow } from "@/lib/data/position-phases";
import { useRouter } from "next/navigation";

/** Admin list of the phases of a position: edit name and type, or delete. */
export function PositionPhaseAdminList({
  phases,
}: {
  phases: PositionPhaseRow[];
}) {
  const router = useRouter();

  if (phases.length === 0) {
    return <p className="text-muted-foreground text-sm">Nessuna fase.</p>;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Fasi</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col divide-y">
        {phases.map((phase) => (
          <div
            key={phase.id}
            className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0"
          >
            <span className="font-medium">{phase.name}</span>
            <span className="text-muted-foreground text-sm">
              {PHASE_TYPE_LABEL[phase.type]}
            </span>
            <div className="ml-auto flex items-center gap-2">
              <PhaseEditDialog
                phase={phase}
                save={adminUpdatePositionPhaseAction}
                withReason
                triggerSize="sm"
              />
              <CorrectionConfirm
                action={(reason) =>
                  adminDeletePositionPhaseAction(phase.id, reason)
                }
                title="Eliminare la fase?"
                description="La preparazione e l'esercizio della fase vengono eliminati con essa, e le fasi delle candidature che l'avevano raggiunta. L'eliminazione resta nello storico ma non si può annullare."
                label="Elimina"
                variant="destructive"
                destructive
                successMessage="Fase eliminata"
                onSuccess={() => router.refresh()}
              />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
