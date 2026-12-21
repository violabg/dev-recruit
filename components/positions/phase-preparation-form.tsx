"use client";

import { WorkSection, ActionBar } from "@/components/work-section";
import { isPhasePrepared } from "@/lib/utils/phase-readiness";
import { useAction } from "@/hooks/use-action";
import { Button, buttonVariants } from "@/components/ui/button";
import { DirectoryUsersField } from "@/components/users/directory-user-picker";
import { TextareaField } from "@/components/ui/rhf-inputs/textarea-field";
import type { UserOption } from "@/lib/data/users";
import {
  generatePhasePreparationAction,
  savePhasePreparationAction,
} from "@/lib/actions/phase-preparations";
import type { PhasePreparationRow } from "@/lib/data/phase-preparations";
import { phasePreparationFormSchema } from "@/lib/schemas/phase-preparation";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect } from "react";
import {
  useFieldArray,
  useForm,
  useWatch,
  type FieldPath,
} from "react-hook-form";
import type { z } from "zod";

type PhasePreparationFormData = z.infer<typeof phasePreparationFormSchema>;

type PhasePreparationFormProps = {
  positionPhaseId: string;
  version: number;
  items: PhasePreparationRow["items"];
  interviewerIds: string[];
  users: UserOption[];
  canEditInterviewers?: boolean;
  /** Contextual link shown in the save bar for the next step */
  nextStep?: { href: Route; label: string };
  /** Notifies the parent workspace when sections 1–3 have unsaved edits */
  onDirtyChange?: (dirty: boolean) => void;
};

/**
 * The preparation of one phase: checklist items, interview questions, AI
 * proposal and predefined interviewers. Saves the whole preparation with its
 * version.
 */
export function PhasePreparationForm({
  positionPhaseId,
  version,
  items,
  interviewerIds,
  users,
  canEditInterviewers = true,
  nextStep,
  onDirtyChange,
}: PhasePreparationFormProps) {
  const { run: save, isPending: isSaving } = useAction();
  const { run: generate, isPending: isGenerating } = useAction();

  const form = useForm<PhasePreparationFormData>({
    resolver: zodResolver(phasePreparationFormSchema),
    defaultValues: {
      positionPhaseId,
      version,
      items: items.map((item) => ({
        kind: item.kind,
        text: item.text,
        origin: item.origin,
      })),
      interviewerIds,
    },
  });

  const { control, handleSubmit, register, getValues, setValue, reset } = form;
  const { fields, append, remove } = useFieldArray({
    control,
    name: "items",
    keyName: "fieldKey",
  });

  const isDirty = form.formState.isDirty;
  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);
  const entries = useWatch({ control, name: "items" });
  const panel = useWatch({ control, name: "interviewerIds" });
  const valid = entries.filter((item) => item.text.trim().length >= 3);
  const checks = valid.filter((item) => item.kind === "checklist").length;
  const ready = isPhasePrepared({
    _count: { items: checks, interviewers: panel.length },
  });

  const addItem = (kind: "checklist" | "question") =>
    append({ kind, text: "", origin: "manual" });

  const onSubmit = (values: PhasePreparationFormData) => {
    save(() => savePhasePreparationAction(values), {
      errorTitle: "Impossibile salvare la preparazione",
      success: "Preparazione salvata",
      onSuccess: ({ version, interviewerIds }) => {
        setValue("version", version);
        setValue("interviewerIds", interviewerIds);
        reset({ ...getValues(), version, interviewerIds });
      },
    });
  };

  const handleGenerate = () => {
    generate(() => generatePhasePreparationAction(positionPhaseId), {
      errorTitle: "Impossibile generare la preparazione",
      success: "Proposta aggiunta: controlla e salva",
      onSuccess: ({ items }) =>
        append(
          items.map((item) => ({
            kind: item.kind,
            text: item.text,
            origin: "position" as const,
          })),
        ),
    });
  };

  const renderItems = (kind: "checklist" | "question") => {
    const rows = fields
      .map((field, index) => ({ field, index }))
      .filter(({ field }) => field.kind === kind);
    const noun = kind === "checklist" ? "Voce" : "Domanda";

    return (
      <div className="flex flex-col gap-2">
        {rows.length === 0 && (
          <p className="text-muted-foreground text-sm">
            {kind === "checklist"
              ? "Nessuna voce: aggiungi cosa l'intervistatore deve verificare."
              : "Nessuna domanda: facoltative, aiutano a condurre la sessione."}
          </p>
        )}
        {rows.map(({ field, index }, position) => (
          <div key={field.fieldKey} className="flex items-start gap-2">
            <span className="pt-2 w-6 text-muted-foreground text-sm tabular-nums">
              {position + 1}.
            </span>
            <div className="flex-1 min-w-0">
              <TextareaField<PhasePreparationFormData>
                control={control}
                name={
                  `items.${index}.text` as FieldPath<PhasePreparationFormData>
                }
                aria-label={`${noun} ${position + 1}`}
                maxLength={500}
                rows={2}
              />
              {field.origin === "position" && (
                <span className="text-muted-foreground text-xs">
                  Proposta dall&apos;AI dalla posizione
                </span>
              )}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => remove(index)}
              aria-label={`Rimuovi ${noun.toLowerCase()} ${position + 1}`}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => addItem(kind)}
          >
            <Plus className="mr-1 size-4" />
            {kind === "checklist" ? "Aggiungi voce" : "Aggiungi domanda"}
          </Button>
        </div>
      </div>
    );
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="flex flex-col gap-4"
      noValidate
    >
      <input type="hidden" {...register("positionPhaseId")} />
      <input type="hidden" {...register("version", { valueAsNumber: true })} />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-band p-4">
        <div>
          <strong
            className={ready ? "text-success" : "text-warning"}
            aria-live="polite"
          >
            {ready
              ? "Requisiti soddisfatti"
              : !checks
                ? "Aggiungi una voce alla checklist"
                : "Scegli un intervistatore"}
          </strong>
          <p className="text-sm text-muted-foreground">
            Checklist · {checks} / Traccia colloquio · {valid.length - checks} /
            Intervistatori · {panel.length}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-demo-target="phase-ai-generate"
          onClick={handleGenerate}
          disabled={isGenerating || isSaving}
        >
          {isGenerating ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" />
              Generazione...
            </>
          ) : (
            <>
              <Sparkles className="mr-2 size-4" />
              Proponi checklist e domande con AI
            </>
          )}
        </Button>
      </div>
      <div className="grid gap-4 @6xl/page:grid-cols-2">
        <WorkSection
          tone="active"
          title="1. Checklist di valutazione"
          description="Cosa verificare durante il colloquio. Serve almeno una voce."
        >
          {renderItems("checklist")}
        </WorkSection>
        <WorkSection
          tone="active"
          title="2. Traccia domande del colloquio"
          description="Facoltativa, per guidare l'intervistatore. Uguale per tutti; le domande su un solo CV si aggiungono nella sua sessione."
        >
          {renderItems("question")}
        </WorkSection>
      </div>
      <WorkSection
        tone="active"
        title="3. Intervistatori predefiniti"
        description="Scegline almeno uno. Puoi cambiare il gruppo quando pianifichi la sessione."
      >
        <div data-demo-target="phase-interviewers">
          <DirectoryUsersField<PhasePreparationFormData>
            control={control}
            name="interviewerIds"
            ariaLabel="Intervistatori predefiniti"
            initialUsers={users}
            canSearchDirectory={canEditInterviewers}
            disabled={!canEditInterviewers}
            description={
              canEditInterviewers
                ? undefined
                : "Solo il responsabile della posizione o un amministratore può modificare gli intervistatori."
            }
            placeholder="Scegli o cerca dipendenti Spindox..."
            showClear
          />
        </div>
      </WorkSection>
      <ActionBar
        hint={
          isDirty ? (
            <span className="mr-auto font-medium text-warning text-sm">
              Modifiche non salvate nella preparazione del colloquio
            </span>
          ) : (
            <span className="mr-auto text-muted-foreground text-xs">
              Salva checklist, traccia domande e intervistatori.
            </span>
          )
        }
      >
        {nextStep && (
          <Link
            href={nextStep.href}
            data-demo-target="phase-next-step"
            className={buttonVariants({
              variant: "outline",
              className: "h-auto min-h-8 max-w-full whitespace-normal wrap-anywhere",
            })}
          >
            {nextStep.label}
            <ArrowRight className="ml-1 size-4" />
          </Link>
        )}
        <Button
          type="submit"
          data-demo-target="phase-save-preparation"
          disabled={isSaving}
        >
          {isSaving ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" />
              Salvataggio...
            </>
          ) : (
            "Salva la preparazione"
          )}
        </Button>
      </ActionBar>
    </form>
  );
}
