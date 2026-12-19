"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  createConfirm,
} from "@/components/ui/alert-dialog";
import {
  getUiSdkAgent,
  getUiSdkHistory,
  setAgentApprovalHandler,
} from "@/lib/ui-sdk-agent";
import { registerTools, type AgentAction } from "@ui-sdk/react/agent";
import { ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";

// Initialize bridge + history eagerly so mounted controls are captured immediately.
getUiSdkAgent();
getUiSdkHistory();

type ApprovalPayload = {
  step: AgentAction;
};

export function UiSdkAgent() {
  const [askApproval] = useState(() => createConfirm<ApprovalPayload>());

  useEffect(() => {
    const unregisterApproval = setAgentApprovalHandler((step, { signal }) =>
      askApproval({ step }, { signal }),
    );
    const agent = getUiSdkAgent();
    // Browser WebMCP registration: the underlying agent's `allow` handler
    // already gates every `data-agent-confirm` control through askApproval.
    const unregisterWebMcp = agent
      ? registerTools(agent, { allow: () => true })
      : undefined;
    return () => {
      unregisterWebMcp?.();
      unregisterApproval();
    };
  }, [askApproval]);

  return (
    <div data-agent-hidden="">
      <AlertDialog controller={askApproval.controller}>
        <AlertDialogContent<ApprovalPayload>>
          {({ payload }) => (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle className="flex items-center gap-2">
                  <ShieldAlert className="size-4 text-warning" />
                  Conferma azione dell&apos;assistente
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {payload?.step.confirm ??
                    "L'assistente AI richiede la tua conferma prima di procedere."}
                </AlertDialogDescription>
                {payload?.step.label && (
                  <p className="text-xs text-muted-foreground">
                    Controllo:{" "}
                    <span className="font-medium text-foreground">
                      {payload.step.label}
                    </span>
                  </p>
                )}
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Rifiuta</AlertDialogCancel>
                <AlertDialogAction>Conferma</AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
