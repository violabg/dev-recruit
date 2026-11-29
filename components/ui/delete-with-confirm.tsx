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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/utils/action-result";
import { Loader2, Trash2 } from "lucide-react";
import { ReactElement, useTransition } from "react";
import { toast } from "sonner";

type DeleteWithConfirmProps = {
  /** The async action to call when the user confirms the deletion */
  deleteAction: () => Promise<void | { success: boolean; error?: string }>;
  /** Optional custom title for the dialog (default: "Sei sicuro?") */
  title?: string;
  /** Optional custom description for the dialog */
  description?: string;
  /** Optional custom label for the delete button (default: "Elimina") */
  label?: string;
  /** Whether to show only the icon without text (default: false) */
  iconOnly?: boolean;
  /** Optional success message shown via toast */
  successMessage?: string;
  /** Optional error message shown via toast */
  errorMessage?: string;
  /** Callback called after successful deletion */
  onSuccess?: () => void;
  /** Button size (default: "sm") */
  size?: "default" | "sm" | "lg" | "icon";
  /** Button variant (default: "destructive") */
  variant?:
    | "default"
    | "destructive"
    | "outline"
    | "secondary"
    | "ghost"
    | "link";
  /**
   * Whether the action destroys data (default: true). When false the dialog's
   * confirm button keeps the neutral style of the trigger variant.
   */
  destructive?: boolean;
  /** Whether the button is disabled */
  disabled?: boolean;
  /** Custom trigger element (overrides default button) */
  children?: ReactElement;
  /** Control open state externally */
  open?: boolean;
  /** Callback when open state changes */
  onOpenChange?: (open: boolean) => void;
};

export function DeleteWithConfirm({
  deleteAction,
  title = "Sei sicuro?",
  description = "Questa azione non può essere annullata. I dati verranno eliminati permanentemente.",
  label = "Elimina",
  iconOnly = false,
  successMessage,
  errorMessage: fallbackMessage = "Errore durante l'eliminazione",
  onSuccess,
  size = "sm",
  variant = "destructive",
  destructive = true,
  disabled = false,
  children,
  open,
  onOpenChange,
}: DeleteWithConfirmProps) {
  const [isPending, startTransition] = useTransition();

  const handleDelete = () => {
    startTransition(async () => {
      try {
        const result = await deleteAction();

        // Handle both void and result object returns
        if (result && typeof result === "object" && "success" in result) {
          if (result.success) {
            if (successMessage) {
              toast.success(successMessage);
            }
            onSuccess?.();
          } else {
            toast.error(result.error || fallbackMessage);
          }
        } else {
          // Assume success if no error was thrown and no result object
          if (successMessage) {
            toast.success(successMessage);
          }
          onSuccess?.();
        }
      } catch (error) {
        // Ignore redirect errors (Next.js uses Error to redirect)
        if (
          error instanceof Error &&
          error.message?.includes("NEXT_REDIRECT")
        ) {
          return;
        }
        toast.error(errorMessage(error, fallbackMessage));
      }
    });
  };

  const defaultTrigger = (
    <Button
      variant={variant}
      size={iconOnly ? "icon" : size}
      disabled={disabled || isPending}
    >
      <Trash2 className={iconOnly ? "size-4" : "mr-1 size-4"} />
      {!iconOnly && label}
    </Button>
  );

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogTrigger render={children ? children : defaultTrigger} />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Annulla</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleDelete}
            disabled={isPending}
            className={
              destructive
                ? "bg-destructive hover:bg-destructive/90 text-primary-foreground"
                : undefined
            }
          >
            {isPending ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                {destructive ? "Eliminazione..." : "Attendere..."}
              </>
            ) : (
              <>
                <Trash2 className="mr-1 size-4" />
                {label}
              </>
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
