"use client";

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
import { SelectField, TextareaField } from "@/components/ui/rhf-inputs";
import { stopApplicationAction } from "@/lib/actions/application-phases";
import { reasonNoteSchema, type ReasonNoteInput } from "@/lib/schemas";
import { errorMessage, unwrap } from "@/lib/utils/action-result";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactElement, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

/**
 * Shared dialog of a stop or a scarto: an active reason and an optional note.
 * The confirm button is destructive; the cancel is outline.
 */
export function ReasonDialog({
  title,
  confirmLabel,
  reasons,
  onConfirm,
  trigger,
}: {
  title: string;
  confirmLabel: string;
  reasons: { id: string; label: string }[];
  onConfirm: (values: ReasonNoteInput) => Promise<void> | void;
  trigger: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const form = useForm<ReasonNoteInput>({
    resolver: zodResolver(reasonNoteSchema),
    values: { reasonId: "", note: "" },
  });

  const onSubmit = form.handleSubmit((values) => {
    startTransition(async () => {
      await onConfirm(values);
      setOpen(false);
      form.reset({ reasonId: "", note: "" });
    });
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger as ReactElement} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Scegli un motivo e, se serve, aggiungi una nota.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <SelectField
            control={form.control}
            name="reasonId"
            label="Motivo"
            placeholder="Scegli un motivo"
            options={reasons.map((reason) => ({
              value: reason.id,
              label: reason.label,
            }))}
            required
          />
          <TextareaField
            control={form.control}
            name="note"
            label="Nota"
            maxLength={2000}
          />

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={isPending}
            >
              Annulla
            </Button>
            <Button type="submit" variant="destructive" disabled={isPending}>
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Outline "Stop" of the application header, with the shared reason dialog. */
export function StopApplicationButton({
  applicationId,
  reasons,
}: {
  applicationId: string;
  reasons: { id: string; label: string }[];
}) {
  const router = useRouter();

  return (
    <ReasonDialog
      title="Ferma la candidatura"
      confirmLabel="Stop"
      reasons={reasons}
      onConfirm={async (values) => {
        try {
          unwrap(
            await stopApplicationAction({
              applicationId,
              reasonId: values.reasonId,
              note: values.note,
            }),
          );
          toast.success("Candidatura fermata");
          router.refresh();
        } catch (error) {
          toast.error(errorMessage(error));
        }
      }}
      trigger={
        <Button type="button" variant="outline">
          Stop
        </Button>
      }
    />
  );
}
