"use client";

import { useAction } from "@/hooks/use-action";
import { Button } from "@/components/ui/button";
import { confirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ActionResult } from "@/lib/utils/action-result";
import { Edit, MoreHorizontal, Trash2 } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

export interface EntityActionsMenuProps {
  entityId: string;
  entityLabel?: string;
  editHref?: Route;
  editLabel?: string;
  deleteAction?: () => Promise<ActionResult | void>;
  deleteTitle?: string;
  deleteDescription?: string;
  deleteErrorMessage?: string;
  deleteSuccessMessage?: string;
  actionsLabel?: string;
  children?: ReactNode;
  onDeleteSuccess?: () => void;
}

export function EntityActionsMenu({
  entityLabel,
  editHref,
  editLabel = "Modifica",
  deleteAction,
  deleteTitle = "Sei sicuro?",
  deleteDescription = "Questa azione non può essere annullata. I dati verranno eliminati permanentemente.",
  deleteErrorMessage = "Errore durante l'eliminazione",
  deleteSuccessMessage,
  actionsLabel = "Azioni",
  children,
  onDeleteSuccess,
}: EntityActionsMenuProps) {
  const { run } = useAction();

  const handleDeleteClick = () => {
    if (!deleteAction) return;
    void confirmDialog({
      title: deleteTitle,
      description: deleteDescription,
      confirmLabel: "Conferma eliminazione",
      destructive: true,
      agentConfirm: `${deleteTitle} — Conferma eliminazione`,
      action: () =>
        run(deleteAction, {
          success: deleteSuccessMessage,
          error: deleteErrorMessage,
          onSuccess: onDeleteSuccess,
        }),
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            className="p-0 w-8 h-8"
            aria-label={
              entityLabel ? `Azioni per ${entityLabel}` : "Apri menu"
            }
          />
        }
      >
        <MoreHorizontal className="size-4" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{actionsLabel}</DropdownMenuLabel>
        </DropdownMenuGroup>
        {editHref && (
          <DropdownMenuItem render={<Link href={editHref} />}>
            <Edit className="mr-1 size-4" />
            {editLabel}
          </DropdownMenuItem>
        )}
        {deleteAction && (
          <DropdownMenuItem
            variant="destructive"
            onClick={handleDeleteClick}
          >
            <Trash2 className="mr-1 size-4" />
            Elimina
          </DropdownMenuItem>
        )}
        {children && (
          <>
            <DropdownMenuSeparator />
            {children}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
