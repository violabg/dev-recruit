"use client";

import { routes } from "@/lib/routes";
import { useAction } from "@/hooks/use-action";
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
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDown, ArrowUp, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { PhaseEditDialog } from "./phase-edit-dialog";
import {
  PHASE_PREPARATION_LINK,
  PHASE_TYPE_LABEL,
  PHASE_TYPE_OPTIONS,
  UNPREPARED_PHASE_LABEL,
} from "@/lib/presentation/phase";
import type { PositionStatus } from "@/lib/schemas";

type PositionPhasesEditorProps = {
  positionId: string;
  phases: PositionPhaseRow[];
  positionStatus?: PositionStatus;
  /** True for interviewers: hides structural path editing (add/rename/reorder/delete) */
  readOnly?: boolean;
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
  positionStatus,
  readOnly = false,
}: PositionPhasesEditorProps) {
  const router = useRouter();
  const firstUnpreparedId = phases.find((phase) => !phase.isPrepared)?.id;
  const { run, isPending } = useAction();

  const form = useForm<PositionPhaseFormData>({
    resolver: zodResolver(positionPhaseFormSchema),
    defaultValues: { name: "", type: "screening" },
  });

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= phases.length) return;

    const ordered = [...phases];
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];

    run(
      () =>
        reorderPositionPhasesAction(
          positionId,
          ordered.map((phase) => phase.id),
        ),
      { onSuccess: () => router.refresh() },
    );
  };

  const onSubmit = (values: PositionPhaseFormData) => {
    run(() => addPositionPhaseAction(positionId, values), {
      onSuccess: () => {
        form.reset({ name: "", type: "screening" });
        router.refresh();
      },
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {readOnly ? (
        <p className="text-muted-foreground text-sm">
          Apri una fase per preparare o aggiornare checklist, domande ed
          esercizio.
        </p>
      ) : positionStatus === "draft" && phases.length > 0 ? (
        <p className="rounded-lg border bg-card px-4 py-3 text-muted-foreground text-sm">
          Posizione in <strong className="text-foreground">Bozza</strong>:
          personalizza o prepara le fasi qui sotto, poi clicca{" "}
          <strong className="text-foreground">Pubblica</strong> in alto per
          iniziare a raccogliere candidature.
        </p>
      ) : null}

      {phases.length > 0 ? (
        <ol className="bg-card border rounded-xl divide-y">
          {phases.map((phase, index) => {
            const href = routes.positionPhase(positionId, phase.id);
            const primary = phase.id === firstUnpreparedId;

            return (
              <li
                key={phase.id}
                className="items-start gap-x-4 gap-y-3 grid grid-cols-[1.5rem_minmax(0,1fr)] @2xl/page:grid-cols-[1.5rem_minmax(0,1fr)_auto] p-4"
              >
                <span className="pt-0.5 font-display font-bold text-muted-foreground tabular-nums">
                  {index + 1}
                </span>
                <div className="flex flex-col gap-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Link
                      href={href}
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
                <div className="flex flex-wrap items-center gap-1 @2xl/page:justify-end col-start-2 @2xl/page:col-start-3">
                  <Link
                    href={href}
                    className={buttonVariants({
                      variant: primary ? "default" : "outline",
                      size: "sm",
                    })}
                  >
                    {phase.isPrepared ? PHASE_PREPARATION_LINK.edit : PHASE_PREPARATION_LINK.prepare}
                  </Link>
                  {!readOnly && (
                    <>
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
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-muted-foreground text-sm">
          {readOnly
            ? "Il responsabile non ha ancora aggiunto fasi a questa posizione."
            : "Nessuna fase: aggiungi la prima dal modulo qui sotto."}
        </p>
      )}

      {!readOnly && (
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex flex-col gap-3 @2xl/page:flex-row @2xl/page:items-end"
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
          <div className="@2xl/page:w-52">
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
      )}
    </div>
  );
}
