"use client";

import { useAction } from "@/hooks/use-action";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { MultiSelectField } from "@/components/ui/rhf-inputs/multi-select-field";
import { TextareaField } from "@/components/ui/rhf-inputs/textarea-field";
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
import { useFieldArray, useForm, type FieldPath } from "react-hook-form";
import type { z } from "zod";

type PhasePreparationFormData = z.infer<typeof phasePreparationFormSchema>;

type PhasePreparationFormProps = {
  positionPhaseId: string;
  version: number;
  items: PhasePreparationRow["items"];
  interviewerIds: string[];
  users: { id: string; name: string }[];
  /** Contextual link shown in the save bar for the next step */
  nextStep?: { href: Route; label: string };
};

/**
 * The preparation of one phase: checklist items, questions, AI proposal and
 * predefined interviewers. Saves the whole preparation with its version.
 */
export function PhasePreparationForm({
  positionPhaseId,
  version,
  items,
  interviewerIds,
  users,
  nextStep,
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

  const addItem = (kind: "checklist" | "question") =>
    append({ kind, text: "", origin: "manual" });

  const onSubmit = (values: PhasePreparationFormData) => {
    save(() => savePhasePreparationAction(values), {
      errorTitle: "Impossibile salvare la preparazione",
      success: "Preparazione salvata",
      onSuccess: ({ version }) => {
        setValue("version", version);
        reset({ ...getValues(), version });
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

      <Card>
        <CardHeader className="flex flex-row flex-wrap justify-between items-start gap-3">
          <div className="flex flex-col gap-1">
            <CardTitle>1. Checklist</CardTitle>
            <CardDescription>
              Cosa verificare in sessione. Serve almeno una voce perché la fase
              sia pronta.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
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
        </CardHeader>
        <CardContent>{renderItems("checklist")}</CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>2. Domande</CardTitle>
          <CardDescription>
            Uguali per ogni candidato della fase. Le domande su un solo
            candidato si aggiungono nella sua sessione.
          </CardDescription>
        </CardHeader>
        <CardContent>{renderItems("question")}</CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>3. Intervistatori predefiniti</CardTitle>
          <CardDescription>
            Proposti quando pianifichi una sessione, che li può cambiare.
            Serve almeno un intervistatore perché la fase sia pronta.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <MultiSelectField<PhasePreparationFormData>
            control={control}
            name="interviewerIds"
            ariaLabel="Intervistatori predefiniti"
            options={users.map((user) => ({
              value: user.id,
              label: user.name,
            }))}
            placeholder="Scegli gli intervistatori..."
            showClear
          />
        </CardContent>
      </Card>

      <div className="bottom-0 z-10 sticky flex flex-wrap justify-end items-center gap-3 bg-band/95 backdrop-blur px-4 py-3 border rounded-xl">
        {isDirty ? (
          <span className="mr-auto font-medium text-warning text-sm">
            Modifiche non salvate (sezioni 1–3)
          </span>
        ) : (
          <span className="mr-auto text-muted-foreground text-xs">
            Salva checklist, domande e intervistatori (sezioni 1–3).
          </span>
        )}
        {nextStep && (
          <Link
            href={nextStep.href}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            {nextStep.label}
            <ArrowRight className="ml-1 size-4" />
          </Link>
        )}
        <Button type="submit" disabled={isSaving}>
          {isSaving ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" />
              Salvataggio...
            </>
          ) : (
            "Salva la preparazione"
          )}
        </Button>
      </div>
    </form>
  );
}
