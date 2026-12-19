"use client";

import { Button } from "@/components/ui/button";
import { DeleteWithConfirm } from "@/components/ui/delete-with-confirm";
import { completeSessionAction } from "@/lib/actions/sessions";
import { CheckCircle2 } from "lucide-react";

/**
 * Ends an in-progress session with confirmation, unlocking feedback submission
 * and closing any live exercise attempt. Shared by the session, live and
 * feedback pages.
 */
export function CompleteSessionButton({
  sessionId,
  variant = "outline",
  size = "default",
  beforeComplete,
  onSuccess,
}: {
  sessionId: string;
  variant?: "default" | "outline";
  size?: "default" | "sm";
  beforeComplete?: () => Promise<boolean>;
  onSuccess?: () => void;
}) {
  return (
    <DeleteWithConfirm
      deleteAction={async () => {
        if (beforeComplete && !(await beforeComplete())) {
          return { success: false, error: "Bozza non salvata. Riprova prima di terminare." };
        }
        return completeSessionAction({ sessionId });
      }}
      title="Terminare la sessione?"
      description="I riscontri diventano inviabili e l'esercizio viene chiuso."
      label="Termina la sessione"
      destructive={false}
      agentConfirm="Terminare la sessione? I riscontri diventano inviabili e l'esercizio viene chiuso."
      successMessage="Sessione conclusa"
      onSuccess={onSuccess}
    >
      <Button type="button" variant={variant} size={size}>
        <CheckCircle2 className="size-4" />
        Termina la sessione
      </Button>
    </DeleteWithConfirm>
  );
}
