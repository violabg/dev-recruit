"use client";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { DeleteWithConfirm } from "@/components/ui/delete-with-confirm";
import { InputField } from "@/components/ui/rhf-inputs/input-field";
import { SelectField } from "@/components/ui/rhf-inputs/select-field";
import { SelectItem } from "@/components/ui/select";
import {
  addPositionPhaseAction,
  removePositionPhaseAction,
  reorderPositionPhasesAction,
  updatePositionPhaseAction,
} from "@/lib/actions/position-phases";
import type { PositionPhaseRow } from "@/lib/data/position-phases";
import {
  positionPhaseFormSchema,
  type PositionPhaseFormData,
} from "@/lib/schemas/position-phase";
import { errorMessage } from "@/lib/utils/action-result";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDown, ArrowUp, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { PhaseEditDialog } from "./phase-edit-dialog";
import {
  PHASE_TYPE_LABEL,
  PHASE_TYPE_OPTIONS,
  UNPREPARED_PHASE_LABEL,
} from "./phase-presentation";
type PositionPhasesEditorProps = {
  positionId: string;
  phases: PositionPhaseRow[];
};

/** One line on what the preparation holds, or what it still lacks. */
function preparationSummary(phase: PositionPhaseRow): string {
  const missing = [
    phase.checklistCount === 0 && "la checklist",
    phase.interviewerNames.length === 0 && "gli intervistatori",
  ].filter(Boolean);

  const parts = [
    `${phase.checklistCount} ${phase.checklistCount === 1 ? "voce" : "voci"} di checklist`,
    `${phase.questionCount} ${phase.questionCount === 1 ? "domanda" : "domande"}`,
    phase.hasExercise ? "con esercizio" : "senza esercizio",
    phase.interviewerNames.length > 0 && phase.interviewerNames.join(", "),
  ].filter(Boolean);

  return missing.length > 0
    ? `${missing.length > 1 ? "Mancano" : "Manca"} ${missing.join(" e ")}. ${parts.join(" · ")}`
    : parts.join(" · ");
}

/**
 * The path of a position: each phase with its preparation state and summary,
 * the link that prepares or edits it, rename, reorder, remove, and the form
 * that adds a phase beyond the path model.
 */
export function PositionPhasesEditor({
  positionId,
  phases,
}: PositionPhasesEditorProps) {
  const router = useRouter();
  const firstUnpreparedId = phases.find((phase) => !phase.isPrepared)?.id;
  const [isPending, startTransition] = useTransition();

  const form = useForm<PositionPhaseFormData>({
    resolver: zodResolver(positionPhaseFormSchema),
    defaultValues: { name: "", type: "screening" },
  });

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= phases.length) return;

    const ordered = [...phases];
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];

    startTransition(async () => {
      const result = await reorderPositionPhasesAction(
        positionId,
        ordered.map((phase) => phase.id),
      );

      if (result && !result.success) {
        toast.error(errorMessage(result.error));
      } else {
        router.refresh();
      }
    });
  };

  const onSubmit = (values: PositionPhaseFormData) => {
    startTransition(async () => {
      const result = await addPositionPhaseAction(positionId, values);

      if (result && !result.success) {
        toast.error(errorMessage(result.error));
      } else {
        form.reset({ name: "", type: "screening" });
        router.refresh();
      }
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {phases.length > 0 ? (
        <ol className="bg-card border rounded-xl divide-y">
          {phases.map((phase, index) => {
            const href = `/dashboard/positions/${positionId}/phases/${phase.id}`;
            const primary = phase.id === firstUnpreparedId;

            return (
              <li
                key={phase.id}
                className="items-start gap-x-4 gap-y-3 grid grid-cols-[1.5rem_minmax(0,1fr)] sm:grid-cols-[1.5rem_minmax(0,1fr)_auto] p-4"
              >
                <span className="pt-0.5 font-display font-bold text-muted-foreground tabular-nums">
                  {index + 1}
                </span>
                <div className="flex flex-col gap-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Link
                      href={href as never}
                      className="font-display font-semibold text-heading hover:underline"
                    >
                      {phase.name}
                    </Link>
                    <span className="text-muted-foreground text-sm">
                      {PHASE_TYPE_LABEL[phase.type]}
                    </span>
                    {phase.isPrepared ? (
                      <Badge className="bg-success/10 text-success">pronta</Badge>
                    ) : (
                      <Badge className="bg-warning/10 text-warning">
                        {UNPREPARED_PHASE_LABEL}
                      </Badge>
                    )}
                  </div>
                  <p className="text-muted-foreground text-sm">
                    {preparationSummary(phase)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1 sm:justify-end col-start-2 sm:col-start-3">
                  <Link
                    href={href as never}
                    className={buttonVariants({
                      variant: primary ? "default" : "outline",
                      size: "sm",
                    })}
                  >
                    {phase.isPrepared ? "Modifica preparazione" : "Prepara la fase"}
                  </Link>
                  <PhaseEditDialog phase={phase} save={updatePositionPhaseAction} />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => move(index, -1)}
                    disabled={index === 0 || isPending}
                    aria-label={`Sposta ${phase.name} prima`}
                  >
                    <ArrowUp className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => move(index, 1)}
                    disabled={index === phases.length - 1 || isPending}
                    aria-label={`Sposta ${phase.name} dopo`}
                  >
                    <ArrowDown className="size-4" />
                  </Button>
                  <DeleteWithConfirm
                    deleteAction={() => removePositionPhaseAction(phase.id)}
                    title="Eliminare la fase?"
                    description="La preparazione e l'esercizio della fase vengono eliminati con essa. Una fase già raggiunta da una candidatura non si elimina."
                    label={`Elimina ${phase.name}`}
                    iconOnly
                    variant="outline"
                    successMessage="Fase eliminata"
                    onSuccess={() => router.refresh()}
                  />
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-muted-foreground text-sm">
          Nessuna fase: aggiungi la prima dal modulo qui sotto.
        </p>
      )}

      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
        noValidate
      >
        <div className="flex-1">
          <InputField<PositionPhaseFormData>
            control={form.control}
            name="name"
            label="Nome della fase"
            placeholder="es. Fase tecnica"
          />
        </div>
        <div className="sm:w-52">
          <SelectField<PositionPhaseFormData>
            control={form.control}
            name="type"
            label="Tipo di fase"
            triggerProps={{ className: "w-full" }}
          >
            {PHASE_TYPE_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectField>
        </div>
        <Button type="submit" disabled={isPending}>
          {isPending ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" />
              Aggiunta...
            </>
          ) : (
            "Aggiungi fase"
          )}
        </Button>
      </form>
    </div>
  );
}
