"use client";

import { PHASE_TYPE_LABEL } from "@/components/positions/phase-presentation";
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
import { errorMessage, type ActionResult } from "@/lib/utils/action-result";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

const TYPE_OPTIONS = [
  { value: "screening", label: PHASE_TYPE_LABEL.screening },
  { value: "technical", label: PHASE_TYPE_LABEL.technical },
  { value: "final", label: PHASE_TYPE_LABEL.final },
];

/** Dialog that edits the name and type of a phase with the caller's action. */
export function PhaseEditDialog({
  phase,
  save,
}: {
  phase: { id: string; name: string; type: PhaseType };
  save: (
    phaseId: string,
    values: PositionPhaseFormData,
  ) => Promise<ActionResult | void>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const form = useForm<PositionPhaseFormData>({
    resolver: zodResolver(positionPhaseFormSchema),
    values: { name: phase.name, type: phase.type },
  });

  const onSubmit = (values: PositionPhaseFormData) => {
    startTransition(async () => {
      const result = await save(phase.id, values);

      if (result && !result.success) {
        toast.error(errorMessage(result.error));
        return;
      }

      toast.success("Fase aggiornata");
      setOpen(false);
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={<Button type="button" variant="outline" size="sm" />}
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
          <div className="flex justify-end">
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
              Salva
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
