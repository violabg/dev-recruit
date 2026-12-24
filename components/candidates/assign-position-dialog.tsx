"use client";

import {
  ChoosePositionDialog,
  type PositionChoice,
} from "@/components/applications/choose-position-dialog";
import { addCandidatesToPositionAction } from "@/lib/actions/applications";
import { Plus } from "lucide-react";

/**
 * Associates a single candidate with an open position they haven't applied to
 * yet, starting the new application in Triage.
 */
export function AssignPositionDialog({
  candidateId,
  onAssigned,
  ...choice
}: PositionChoice & { candidateId: string; onAssigned?: () => void }) {
  return (
    <ChoosePositionDialog
      {...choice}
      trigger={
        <>
          <Plus className="mr-1 size-4" />
          Associa a una posizione
        </>
      }
      title="Associa a una posizione"
      description="Crea una nuova candidatura in Triage per una posizione aperta."
      placeholder="Scegli una posizione aperta"
      confirmLabel="Associa"
      action={(positionId) =>
        addCandidatesToPositionAction({
          positionId,
          candidateIds: [candidateId],
        })
      }
      successTitle={(result) =>
        result.created > 0
          ? "Candidatura creata in triage"
          : "Candidato già presente in questa posizione"
      }
      onSuccess={onAssigned}
    />
  );
}
