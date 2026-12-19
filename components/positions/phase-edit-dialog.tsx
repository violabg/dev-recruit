"use client";

import { useAction } from "@/hooks/use-action";
import { CorrectionReasonField } from "@/components/admin/correction-confirm";
import { PHASE_TYPE_LABEL } from "@/lib/presentation/phase";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { InputField, SelectField } from "@/components/ui/rhf-inputs";
import { SelectItem } from "@/components/ui/select";
import type { PhaseType } from "@/lib/prisma/client";
import {
  positionPhaseFormSchema,
  type PositionPhaseFormData,
} from "@/lib/schemas/position-phase";
import type { ActionResult } from "@/lib/utils/action-result";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";

const TYPE_OPTIONS = [
  { value: "screening", label: PHASE_TYPE_LABEL.screening },
  { value: "technical", label: PHASE_TYPE_LABEL.technical },
  { value: "final", label: PHASE_TYPE_LABEL.final },
];

/**
 * Dialog that edits the name and type of a phase with the caller's action.
 * With `withReason` (admin area) it asks the reason of the correction too.
 */
export function PhaseEditDialog({
  phase,
  save,
  withReason = false,
  triggerSize = "default",
}: {
  phase: { id: string; name: string; type: PhaseType };
  save: (
    phaseId: string,
    values: PositionPhaseFormData,
    reason: string,
  ) => Promise<ActionResult | void>;
  withReason?: boolean;
  /** The size of the buttons the trigger stands next to */
  triggerSize?: "default" | "sm";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { run, isPending } = useAction();
  const [reason, setReason] = useState("");

  const form = useForm<PositionPhaseFormData>({
    resolver: zodResolver(positionPhaseFormSchema),
    values: { name: phase.name, type: phase.type },
  });

  const onSubmit = (values: PositionPhaseFormData) => {
    run(() => save(phase.id, values, reason.trim()), {
      success: "Fase aggiornata",
      onSuccess: () => {
        setOpen(false);
        setReason("");
        router.refresh();
      },
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen, details) => {
        if (
          !nextOpen &&
          (isPending ||
            (details.reason === "outside-press" && form.formState.isDirty))
        ) {
          details.cancel();
          return;
        }
        setOpen(nextOpen);
      }}
    >
      <DialogTrigger
        render={<Button type="button" variant="outline" size={triggerSize} />}
      >
        Rinomina
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Modifica fase</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex flex-col gap-4"
          noValidate
        >
          <InputField
            control={form.control}
            name="name"
            label="Nome della fase"
            disabled={isPending}
            required
          />
          <SelectField
            control={form.control}
            name="type"
            label="Tipo di fase"
            triggerProps={{ disabled: isPending }}
            required
          >
            {TYPE_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectField>
          {withReason && (
            <CorrectionReasonField value={reason} onChange={setReason} />
          )}
          <div className="flex justify-end">
            <Button
              type="submit"
              loading={isPending}
              disabled={withReason && !reason.trim()}
            >
              Salva
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
