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
} from "@/components/ui/alert-dialog";
import {
  getUiSdkAgent,
  getUiSdkHistory,
  registerUiSdkWebMcpTools,
  setAgentApprovalHandler,
} from "@/lib/ui-sdk-agent";
import type { AgentAction } from "@ui-sdk/react/agent";
import { ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";

// Initialize bridge + history eagerly on the client so components are captured
// as soon as they mount.
getUiSdkAgent();
getUiSdkHistory();

type PendingApproval = {
  step: AgentAction;
  resolve: (approved: boolean) => void;
};

/**
 * Connects the UI SDK agent bridge, registers WebMCP browser tools
 * (`document.modelContext`), and renders an in-app approval dialog for
 * consequential actions annotated with `data-agent-confirm`.
 */
export function UiSdkAgent() {
  const [pending, setPending] = useState<PendingApproval | null>(null);

  useEffect(() => {
    const unregisterWebMcp = registerUiSdkWebMcpTools();
    const unregisterApproval = setAgentApprovalHandler(
      (step, { signal }) =>
        new Promise<boolean>((resolve) => {
          if (signal.aborted) {
            resolve(false);
            return;
          }

          let settled = false;
          const finish = (approved: boolean) => {
            if (settled) return;
            settled = true;
            signal.removeEventListener("abort", onAbort);
            setPending((current) =>
              current?.resolve === finish ? null : current,
            );
            resolve(approved);
          };

          const onAbort = () => finish(false);
          signal.addEventListener("abort", onAbort, { once: true });

          setPending({ step, resolve: finish });
        }),
    );

    return () => {
      unregisterApproval();
      unregisterWebMcp();
    };
  }, []);

  return (
    <div data-agent-hidden="">
      <AlertDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) {
            pending?.resolve(false);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <ShieldAlert className="size-4 text-warning" />
              Conferma azione dell&apos;assistente
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pending?.step.confirm ??
                "L'assistente AI richiede la tua conferma prima di procedere."}
            </AlertDialogDescription>
            {pending?.step.label && (
              <p className="text-xs text-muted-foreground">
                Controllo:{" "}
                <span className="font-medium text-foreground">
                  {pending.step.label}
                </span>
              </p>
            )}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => pending?.resolve(false)}>
              Rifiuta
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => pending?.resolve(true)}>
              Conferma
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
