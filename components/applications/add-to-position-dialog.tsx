"use client";

import { addApplicationToPositionAction } from "@/lib/actions/applications";
import { routes } from "@/lib/routes";
import { useRouter } from "next/navigation";
import {
  ChoosePositionDialog,
  type PositionChoice,
} from "./choose-position-dialog";

/** "Aggiungi a un'altra posizione": a new triage application, nothing copied. */
export function AddToPositionDialog({
  applicationId,
  ...choice
}: PositionChoice & { applicationId: string }) {
  const router = useRouter();

  return (
    <ChoosePositionDialog
      {...choice}
      trigger="Aggiungi a un'altra posizione"
      title="Aggiungi a un'altra posizione"
      description="La nuova candidatura parte da Triage. La candidatura attuale resta com'è."
      placeholder="Scegli una posizione"
      confirmLabel="Aggiungi"
      action={(positionId) =>
        addApplicationToPositionAction({ applicationId, positionId })
      }
      successTitle={() => "Candidatura creata in triage"}
      onSuccess={(result) =>
        router.push(routes.application(result.applicationId))
      }
    />
  );
}
