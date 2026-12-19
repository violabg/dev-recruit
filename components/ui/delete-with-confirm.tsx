"use client";

import { useAction } from "@/hooks/use-action";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  appConfirm,
  ConfirmDialogHost,
  confirmDialog,
  isConfirmHostMounted,
  useIsConfirmHostMounted,
  type ConfirmDialogPayload,
} from "@/components/ui/confirm-dialog";
import type { ActionResult } from "@/lib/utils/action-result";
import { Trash2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";

type DeleteWithConfirmProps = {
  deleteAction: () => Promise<ActionResult | void>;
  title?: string;
  description?: string;
  label?: string;
  confirmLabel?: string;
  iconOnly?: boolean;
  successMessage?: string;
  errorMessage?: string;
  onSuccess?: () => void;
  /** Where to go once the delete succeeds, typically the list of the deleted item */
  redirectTo?: Route;
  size?: "default" | "sm" | "lg" | "icon";
  variant?:
    | "default"
    | "destructive"
    | "outline"
    | "secondary"
    | "ghost"
    | "link";
  destructive?: boolean;
  /** Optional explicit agent confirmation prompt (defaults to title + confirmLabel when destructive). */
  agentConfirm?: string;
  disabled?: boolean;
  children?: ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export function DeleteWithConfirm({
  deleteAction,
  title = "Sei sicuro?",
  description = "Questa azione non può essere annullata. I dati verranno eliminati permanentemente.",
  label = "Elimina",
  confirmLabel,
  iconOnly = false,
  successMessage,
  errorMessage: fallbackMessage = "Errore durante l'eliminazione",
  onSuccess,
  redirectTo,
  size = "sm",
  variant = "destructive",
  destructive = true,
  agentConfirm,
  disabled = false,
  children,
  open,
  onOpenChange,
}: DeleteWithConfirmProps) {
  const { run, isPending } = useAction();
  const router = useRouter();
  const hostMounted = useIsConfirmHostMounted();
  const [fallbackHost, setFallbackHost] = useState(false);

  const resolvedConfirmLabel =
    confirmLabel ?? (destructive ? "Conferma eliminazione" : "Conferma");

  const payload: ConfirmDialogPayload = {
    title,
    description,
    confirmLabel: resolvedConfirmLabel,
    destructive,
    agentConfirm:
      agentConfirm ??
      (destructive ? `${title} — ${resolvedConfirmLabel}` : undefined),
    action: () =>
      run(deleteAction, {
        success: successMessage,
        error: fallbackMessage,
        onSuccess: () => {
          onSuccess?.();
          if (redirectTo) router.push(redirectTo);
        },
      }),
  };

  const payloadRef = useRef(payload);
  useEffect(() => {
    payloadRef.current = payload;
  });

  const onOpenChangeRef = useRef(onOpenChange);
  useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  });

  const renderFallbackHost = fallbackHost || (Boolean(open) && !hostMounted);

  useEffect(() => {
    if (!fallbackHost && !open) return;
    const controller = new AbortController();
    void confirmDialog(payloadRef.current, { signal: controller.signal }).then(
      () => {
        setFallbackHost(false);
        onOpenChangeRef.current?.(false);
      },
    );
    return () => controller.abort();
  }, [fallbackHost, open]);

  if (open !== undefined && !children) {
    return renderFallbackHost ? (
      <ConfirmDialogHost registerAsGlobal={false} />
    ) : null;
  }

  const defaultTrigger = (
    <Button
      variant={variant}
      size={iconOnly ? "icon" : size}
      disabled={disabled || isPending}
      aria-label={iconOnly ? label : undefined}
    >
      <Trash2 className={iconOnly ? "size-4" : "mr-1 size-4"} />
      {!iconOnly && label}
    </Button>
  );

  return (
    <>
      <AlertDialogTrigger
        controller={appConfirm.controller}
        payload={payload}
        disabled={disabled || isPending}
        onClick={() => {
          if (!isConfirmHostMounted()) {
            setFallbackHost(true);
          }
        }}
        render={children ? children : defaultTrigger}
      />
      {renderFallbackHost && <ConfirmDialogHost registerAsGlobal={false} />}
    </>
  );
}
