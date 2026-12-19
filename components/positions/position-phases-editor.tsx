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
import { updatePositionStatusAction } from "@/lib/actions/positions";
import type { PositionPhaseRow } from "@/lib/data/position-phases";
import {
  positionPhaseFormSchema,
  type PositionPhaseFormData,
} from "@/lib/schemas/position-phase";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  SortableHandle,
  SortableItem,
  SortableList,
} from "@/components/ui/sortable-list-parts";
import {
  ArrowDown,
  ArrowUp,
  Check,
  FileCode2,
  GripVertical,
  ListChecks,
  Loader2,
  MessageSquareText,
  Send,
  Users,
} from "lucide-react";
import { cn } from "cn";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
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

/** Visual chips showing what is already configured in a phase and what is missing. */
function PhaseSummaryChips({ phase }: { phase: PositionPhaseRow }) {
  const missingChecklist = phase.checklistCount === 0;
  const missingInterviewers = phase.interviewerNames.length === 0;

  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-md border px-2 py-0.5",
          missingChecklist
            ? "border-warning/40 bg-warning/10 font-medium text-warning"
            : "bg-muted/50 text-muted-foreground",
        )}
      >
        <ListChecks className="size-3 shrink-0" aria-hidden="true" />
        {missingChecklist
          ? "Manca checklist"
          : `${phase.checklistCount} ${phase.checklistCount === 1 ? "voce" : "voci"} checklist`}
      </span>
      <span className="inline-flex items-center gap-1 rounded-md border bg-muted/50 px-2 py-0.5 text-muted-foreground">
        <MessageSquareText className="size-3 shrink-0" aria-hidden="true" />
        {phase.questionCount === 0
          ? "Nessuna traccia"
          : `${phase.questionCount} ${phase.questionCount === 1 ? "domanda" : "domande"} traccia`}
      </span>
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-md border px-2 py-0.5",
          missingInterviewers
            ? "border-warning/40 bg-warning/10 font-medium text-warning"
            : "bg-muted/50 text-muted-foreground",
        )}
      >
        <Users className="size-3 shrink-0" aria-hidden="true" />
        {missingInterviewers
          ? "Mancano intervistatori"
          : phase.interviewerNames.join(", ")}
      </span>
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-md border px-2 py-0.5",
          phase.hasExercise
            ? "border-section-exercises/40 bg-section-exercises/10 font-medium text-foreground"
            : "bg-muted/30 text-muted-foreground",
        )}
      >
        <FileCode2 className="size-3 shrink-0" aria-hidden="true" />
        {phase.hasExercise ? "Esercizio collegato" : "Senza esercizio"}
      </span>
    </div>
  );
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
  const [orderedPhases, setOrderedPhases] = useState(phases);
  const [prevPhases, setPrevPhases] = useState(phases);
  if (phases !== prevPhases) {
    setPrevPhases(phases);
    setOrderedPhases(phases);
  }
  const byId = useMemo(
    () => new Map(orderedPhases.map((phase) => [phase.id, phase])),
    [orderedPhases],
  );
  const phaseIds = useMemo(
    () => orderedPhases.map((phase) => phase.id),
    [orderedPhases],
  );
  const firstUnprepared = orderedPhases.find((phase) => !phase.isPrepared);
  const firstUnpreparedId = firstUnprepared?.id;
  const preparedCount = orderedPhases.filter((phase) => phase.isPrepared).length;
  const allPrepared =
    orderedPhases.length > 0 && preparedCount === orderedPhases.length;
  const { run, isPending } = useAction();
  const { run: runPublish, isPending: isPublishing } = useAction();

  const form = useForm<PositionPhaseFormData>({
    resolver: zodResolver(positionPhaseFormSchema),
    defaultValues: { name: "", type: "screening" },
  });

  const commitOrder = (nextIds: string[]) => {
    const previous = orderedPhases;
    const next = nextIds
      .map((id) => byId.get(id))
      .filter((phase): phase is PositionPhaseRow => phase !== undefined);
    if (next.length !== previous.length) return;

    setOrderedPhases(next);
    run(() => reorderPositionPhasesAction(positionId, nextIds), {
      onSuccess: () => router.refresh(),
      onError: () => setOrderedPhases(previous),
    });
  };

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= orderedPhases.length) return;

    const nextIds = [...phaseIds];
    [nextIds[index], nextIds[target]] = [nextIds[target], nextIds[index]];
    commitOrder(nextIds);
  };

  const onSubmit = (values: PositionPhaseFormData) => {
    run(() => addPositionPhaseAction(positionId, values), {
      onSuccess: () => {
        form.reset({ name: "", type: "screening" });
        router.refresh();
      },
    });
  };

  const handlePublish = () => {
    runPublish(
      () => updatePositionStatusAction({ positionId, status: "open" }),
      {
        success: "Posizione pubblicata",
        onSuccess: () => router.refresh(),
      },
    );
  };

  const draftSteps = [
    {
      label: "Dati base",
      detail: "Posizione creata",
      done: true,
    },
    {
      label: "Fasi del percorso",
      detail:
        orderedPhases.length > 0
          ? `${orderedPhases.length} ${orderedPhases.length === 1 ? "fase definita" : "fasi definite"}`
          : "Aggiungi almeno una fase",
      done: orderedPhases.length > 0,
    },
    {
      label: "Preparazione fasi",
      detail:
        orderedPhases.length === 0
          ? "Checklist, intervistatori, esercizio"
          : `${preparedCount} di ${orderedPhases.length} pronte`,
      done: allPrepared,
    },
    {
      label: "Pubblica",
      detail:
        orderedPhases.length === 0
          ? "Serve almeno una fase"
          : allPrepared
            ? "Pronta per le candidature"
            : "Puoi pubblicare anche prima",
      done: false,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {readOnly ? (
        <p className="text-muted-foreground text-sm">
          Apri una fase per preparare o aggiornare checklist, traccia domande ed
          esercizio pratico.
        </p>
      ) : positionStatus === "draft" ? (
        <section
          aria-label="Avanzamento preparazione bozza"
          className="rounded-xl border bg-band p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-display text-sm font-bold text-heading">
                Posizione in Bozza · Come prepararla e pubblicarla
              </p>
              <p className="text-xs text-muted-foreground">
                Definisci le fasi, apri ciascuna fase per impostare checklist,
                intervistatori ed eventuale esercizio pratico, poi pubblica.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {firstUnprepared && (
                <Link
                  href={routes.positionPhase(positionId, firstUnprepared.id)}
                  className={buttonVariants({
                    variant: allPrepared ? "outline" : "default",
                    size: "sm",
                  })}
                >
                  Prepara: {firstUnprepared.name}
                </Link>
              )}
              {orderedPhases.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant={allPrepared ? "default" : "outline"}
                  disabled={isPublishing || isPending}
                  onClick={handlePublish}
                >
                  {isPublishing ? (
                    <Loader2 className="mr-1 size-4 animate-spin" />
                  ) : (
                    <Send className="mr-1 size-4" />
                  )}
                  Pubblica posizione
                </Button>
              )}
            </div>
          </div>
          <ol className="mt-3 grid gap-2 @2xl/page:grid-cols-4">
            {draftSteps.map((step, i) => (
              <li
                key={step.label}
                className={cn(
                  "flex items-start gap-2 rounded-lg border px-3 py-2 text-xs",
                  step.done
                    ? "border-success/30 bg-success/5"
                    : "bg-card",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                    step.done
                      ? "bg-success text-white"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {step.done ? <Check className="size-2.5" strokeWidth={3} /> : i + 1}
                </span>
                <div className="min-w-0">
                  <div className="font-semibold text-foreground">
                    {step.label}
                  </div>
                  <div className="text-muted-foreground">{step.detail}</div>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {orderedPhases.length > 0 ? (
        <SortableList
          aria-label="Ordine delle fasi del percorso"
          value={phaseIds}
          items={orderedPhases.map((phase) => ({
            value: phase.id,
            label: phase.name,
          }))}
          onValueChange={commitOrder}
          disabled={readOnly || isPending}
          render={<ol className="bg-card border rounded-xl divide-y" />}
        >
          {({ order }) =>
            order.map((phaseId, index) => {
              const phase = byId.get(phaseId);
              if (!phase) return null;
              const href = routes.positionPhase(positionId, phase.id);
              const primary = phase.id === firstUnpreparedId;

              return (
                <SortableItem
                  key={phase.id}
                  value={phase.id}
                  disabled={readOnly}
                  render={
                    <li className="items-start gap-x-4 gap-y-3 grid grid-cols-[auto_minmax(0,1fr)] @2xl/page:grid-cols-[auto_minmax(0,1fr)_auto] p-4 data-dragging:relative data-dragging:z-10 data-dragging:bg-card data-dragging:shadow-md data-moving:ring-2 data-moving:ring-ring data-dragging:[translate:var(--drag-x,0)_var(--drag-y,0)]" />
                  }
                >
                  <div className="flex items-center gap-1 pt-0.5">
                    {!readOnly && (
                      <SortableHandle
                        value={phase.id}
                        aria-label={`Riordina ${phase.name}`}
                        className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:text-foreground cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-moving:bg-accent data-moving:text-accent-foreground"
                      >
                        <GripVertical className="size-4" aria-hidden="true" />
                      </SortableHandle>
                    )}
                    <span className="flex size-7 items-center justify-center rounded-full bg-primary/10 font-display font-bold text-primary-ink tabular-nums">
                      {index + 1}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <Link
                        href={href}
                        className="font-display text-lg font-bold text-heading hover:underline"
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
                    <PhaseSummaryChips phase={phase} />
                  </div>
                  <div className="flex flex-wrap items-center gap-1 @2xl/page:justify-end col-start-2 @2xl/page:col-start-3">
                    <Link
                      href={href}
                      data-demo-target={primary ? "prepare-first-phase" : undefined}
                      data-demo-phase-name={phase.name}
                      className={buttonVariants({
                        variant: primary ? "default" : "outline",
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
                          disabled={index === orderedPhases.length - 1 || isPending}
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
                </SortableItem>
              );
            })
          }
        </SortableList>
      ) : (
        <p className="text-muted-foreground text-sm">
          {readOnly
            ? "Il responsabile non ha ancora aggiunto fasi a questa posizione."
            : "Nessuna fase: aggiungi la prima dal modulo qui sotto."}
        </p>
      )}

      {!readOnly && (
        <section
          aria-label="Aggiungi una nuova fase"
          data-demo-target="add-phase-form"
          className="rounded-xl border border-dashed bg-card/60 p-4"
        >
          <p className="mb-3 text-sm font-medium text-foreground">
            Aggiungi una fase al percorso
          </p>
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
            <Button
              type="submit"
              size="lg"
              data-demo-target="add-phase-submit"
              disabled={isPending}
            >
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
        </section>
      )}
    </div>
  );
}
