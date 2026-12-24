"use client";

import { useAction } from "@/hooks/use-action";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/utils/action-result";
import { Loader2 } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

/**
 * An admin correction confirmed with its reason: deletions, guided
 * corrections and undos from the history. The reason goes to the history.
 */
export function CorrectionConfirm({
  action,
  title,
  description,
  label,
  icon,
  confirmLabel = "Conferma",
  successMessage,
  variant = "outline",
  destructive = false,
  onSuccess,
}: {
  action: (reason: string) => Promise<ActionResult<object> | void>;
  title: string;
  description: string;
  label: string;
  icon?: ReactNode;
  confirmLabel?: string;
  successMessage: string;
  variant?: "outline" | "destructive" | "secondary" | "ghost";
  destructive?: boolean;
  onSuccess?: () => void;
}) {
  const { run, isPending } = useAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const id = useId();

  const confirm = () => {
    void run(() => action(reason.trim()), {
      success: successMessage,
      onSuccess: () => {
        setOpen(false);
        setReason("");
        onSuccess?.();
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={<Button type="button" variant={variant} size="sm" />}
      >
        {icon}
        {label}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor={id}>Motivo della correzione</FieldLabel>
          <Textarea
            id={id}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={500}
            placeholder="Perché serve questa correzione"
          />
        </Field>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={isPending}
          >
            Annulla
          </Button>
          <Button
            type="button"
            variant={destructive ? "destructive" : "default"}
            data-agent-confirm={`${title} — ${confirmLabel}`}
            onClick={confirm}
            disabled={!reason.trim() || isPending}
          >
            {isPending && <Loader2 className="size-4 animate-spin" />}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The reason field of an admin edit form: the save stays disabled without it */
export function CorrectionReasonField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <Field>
      <FieldLabel htmlFor={id}>Motivo della correzione</FieldLabel>
      <Textarea
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={500}
        placeholder="Perché serve questa correzione: resta nello storico"
      />
    </Field>
  );
}
