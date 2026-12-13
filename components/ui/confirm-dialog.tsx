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
import { Loader2, Trash2 } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

export type ConfirmDialogPayload = {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  pendingLabel?: string;
  destructive?: boolean;
  agentConfirm?: string;
  action?: () => Promise<unknown> | void;
};

export const appConfirm = createConfirm<ConfirmDialogPayload>();

let mountedHosts = 0;
const hostListeners = new Set<() => void>();

function notifyHostListeners() {
  for (const listener of hostListeners) {
    listener();
  }
}

export function isConfirmHostMounted(): boolean {
  return mountedHosts > 0;
}

export function useIsConfirmHostMounted(): boolean {
  return useSyncExternalStore(
    (listener) => {
      hostListeners.add(listener);
      return () => {
        hostListeners.delete(listener);
      };
    },
    () => mountedHosts > 0,
    () => true,
  );
}

export function confirmDialog(
  payload: ConfirmDialogPayload,
  options?: { signal?: AbortSignal },
): Promise<boolean> {
  return appConfirm(payload, options);
}

export function ConfirmDialogHost({
  registerAsGlobal = true,
}: {
  registerAsGlobal?: boolean;
} = {}) {
  useEffect(() => {
    if (!registerAsGlobal) return;
    mountedHosts += 1;
    notifyHostListeners();
    return () => {
      mountedHosts -= 1;
      notifyHostListeners();
    };
  }, [registerAsGlobal]);

  // An action that ends in redirect() never settles on the client: Next
  // navigates instead. The host outlives the page, so the arrival on the new
  // route closes the question it left pending.
  const pathname = usePathname();
  useEffect(() => {
    if (appConfirm.controller.isOpen()) appConfirm.controller.close();
  }, [pathname]);

  return (
    <AlertDialog
      controller={appConfirm.controller}
      pendingAnnouncement="Operazione in corso"
    >
      <AlertDialogContent<ConfirmDialogPayload>>
        {({ payload }) => {
          const destructive = payload?.destructive ?? true;
          const confirmLabel =
            payload?.confirmLabel ??
            (destructive ? "Conferma eliminazione" : "Conferma");
          const pendingLabel =
            payload?.pendingLabel ??
            (destructive ? "Eliminazione..." : "Attendere...");

          return (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {payload?.title ?? "Conferma azione"}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {payload?.description ??
                    "Questa azione non può essere annullata."}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>
                  {payload?.cancelLabel ?? "Annulla"}
                </AlertDialogCancel>
                <AlertDialogAction
                  action={payload?.action}
                  data-agent-confirm={payload?.agentConfirm}
                  className={
                    destructive
                      ? "bg-destructive hover:bg-destructive/90 text-primary-foreground"
                      : undefined
                  }
                >
                  {({ pending }) =>
                    pending ? (
                      <>
                        <Loader2
                          className="mr-2 size-4 animate-spin"
                          aria-hidden="true"
                        />
                        {pendingLabel}
                      </>
                    ) : (
                      <>
                        {destructive && (
                          <Trash2 className="mr-1 size-4" aria-hidden="true" />
                        )}
                        {confirmLabel}
                      </>
                    )
                  }
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          );
        }}
      </AlertDialogContent>
    </AlertDialog>
  );
}
