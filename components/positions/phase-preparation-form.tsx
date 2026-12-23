"use client";

import { WorkSection, ActionBar } from "@/components/work-section";
import { StatusLine } from "@/components/status-line";
import {
  PhaseExerciseSection,
  type PhaseExerciseSectionProps,
} from "./phase-exercise-section";
import { SESSION_ITEM_GROUPS } from "@/lib/presentation/session";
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
import { useState } from "react";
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
  interviewers: PhasePreparationRow["interviewers"];
  users: UserOption[];
  /** Whoever cannot prepare the phase only reads it */
  canPrepare?: boolean;
  canEditInterviewers?: boolean;
  /** The responsible, named to whoever cannot act */
  ownerName: string;
  /** Contextual link to the next step, shown while reading */
  nextStep?: { href: Route; label: string };
  exerciseSectionProps?: Omit<
    PhaseExerciseSectionProps,
    "hasUnsavedPreparation" | "editing" | "canPrepare"
  >;
};

/**
 * The preparation of one phase, read first: what to verify, what to ask and
 * who interviews, with the status line saying what is missing. "Modifica"
 * turns the whole page into the form, saved at once with its version.
 */
export function PhasePreparationForm({
  positionPhaseId,
  version,
  items,
  interviewers,
  users,
  canPrepare = true,
  canEditInterviewers = true,
  ownerName,
  nextStep,
  exerciseSectionProps,
}: PhasePreparationFormProps) {
  const [editing, setEditing] = useState(false);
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
      interviewerIds: interviewers.map((person) => person.userId),
    },
  });

  const { control, handleSubmit, register, getValues, setValue, reset } = form;
  const { fields, append, remove } = useFieldArray({
    control,
    name: "items",
    keyName: "fieldKey",
  });

  const isDirty = form.formState.isDirty;
  const entries = useWatch({ control, name: "items" });
  const panel = useWatch({ control, name: "interviewerIds" });
  const valid = entries.filter((item) => item.text.trim().length >= 3);
  const checks = valid.filter((item) => item.kind === "checklist").length;
  const ready = isPhasePrepared({
    _count: { items: checks, interviewers: panel.length },
  });

  const names = panel.map(
    (id) =>
      interviewers.find((person) => person.userId === id)?.name ??
      users.find((person) => person.id === id)?.name ??
      "Nuovo intervistatore",
  );
  const missing = !checks
    ? "aggiungi almeno una voce da verificare"
    : "scegli almeno un intervistatore";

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
        setEditing(false);
      },
    });
  };

  const writeByHand = () => {
    setEditing(true);
    if (!checks) addItem("checklist");
  };

  const cancel = () => {
    reset();
    setEditing(false);
  };

  const handleGenerate = () => {
    setEditing(true);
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
                rows={1}
                className="min-h-9"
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

  const generateButton = (
    <Button
      type="button"
      variant={editing ? "outline" : "default"}
      data-demo-target="phase-ai-generate"
      onClick={handleGenerate}
      disabled={isGenerating || isSaving}
    >
      {isGenerating ? (
        <Loader2 className="size-4 animate-spin" />
      ) : (
        <Sparkles className="size-4" />
      )}
      {isGenerating ? "Generazione..." : "Proponi checklist e domande con AI"}
    </Button>
  );

  const renderStatus = () => {
    if (editing) {
      return (
        <StatusLine tone="turn" lead="Stai modificando" actions={generateButton}>
          vale per tutti i candidati della fase ·{" "}
          <span className={ready ? "text-success" : "text-warning"}>
            {ready ? "Requisiti soddisfatti" : missing}
          </span>
        </StatusLine>
      );
    }
    if (ready) {
      return (
        <StatusLine
          tone="done"
          lead="Pronta"
          actions={
            <>
              {nextStep && (
                <Link
                  href={nextStep.href}
                  data-demo-target="phase-next-step"
                  className={buttonVariants({
                    variant: "outline",
                    className:
                      "h-auto min-h-8 max-w-full whitespace-normal wrap-anywhere",
                  })}
                >
                  {nextStep.label}
                  <ArrowRight className="size-4" />
                </Link>
              )}
              {canPrepare && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditing(true)}
                >
                  Modifica
                </Button>
              )}
            </>
          }
        >
          nessuna azione richiesta
        </StatusLine>
      );
    }
    if (!canPrepare) {
      return (
        <StatusLine tone="waiting" lead="Da preparare">
          tocca a {ownerName}, responsabile della posizione
        </StatusLine>
      );
    }
    return (
      <StatusLine
        tone="turn"
        lead="Tocca a te"
        actions={
          checks ? (
            <Button type="button" onClick={() => setEditing(true)}>
              Modifica
            </Button>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={writeByHand}>
                Scrivi a mano
              </Button>
              {generateButton}
            </>
          )
        }
      >
        {missing} prima del primo colloquio
      </StatusLine>
    );
  };

  const renderReading = () => {
    const lines = (kind: "checklist" | "question") =>
      entries.filter((item) => item.kind === kind);
    const checklist = lines("checklist");
    const questions = lines("question");
    return (
      <>
        <div className="grid items-start gap-4 @4xl/page:grid-cols-2">
          <WorkSection
            title={SESSION_ITEM_GROUPS.checklist}
            description="Finisce nel resoconto di ogni intervistatore."
          >
            {checklist.length > 0 ? (
              <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-primary">
                {checklist.map((item, index) => (
                  <li key={index}>{item.text}</li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">Nessuna voce: ne serve almeno una.</p>
            )}
          </WorkSection>
          <WorkSection
            title={SESSION_ITEM_GROUPS.questions}
            description="Facoltativo: aiuta a condurre il colloquio."
          >
            {questions.length > 0 ? (
              <ol className="flex list-decimal flex-col gap-2 pl-5 marker:text-muted-foreground">
                {questions.map((item, index) => (
                  <li key={index}>{item.text}</li>
                ))}
              </ol>
            ) : (
              <p className="text-muted-foreground">Nessuna domanda.</p>
            )}
          </WorkSection>
        </div>
        <WorkSection title="Intervistatori predefiniti">
          <p className={names.length > 0 ? undefined : "text-muted-foreground"}>
            {names.length > 0
              ? names.join(", ")
              : "Nessuno: ne serve almeno uno."}
          </p>
        </WorkSection>
      </>
    );
  };

  const renderEditing = () => (
    <>
      <div className="grid items-start gap-4 @4xl/page:grid-cols-2">
        <WorkSection
          tone="active"
          title={SESSION_ITEM_GROUPS.checklist}
          description="Finisce nel resoconto di ogni intervistatore. Serve almeno una voce."
        >
          {renderItems("checklist")}
        </WorkSection>
        <WorkSection
          tone="active"
          title={SESSION_ITEM_GROUPS.questions}
          description="Facoltativo. Le domande su un solo CV si aggiungono nella sua sessione."
        >
          {renderItems("question")}
        </WorkSection>
      </div>
      <WorkSection
        tone={canEditInterviewers ? "active" : "plain"}
        title="Intervistatori predefiniti"
        description={
          canEditInterviewers
            ? "Scegline almeno uno. Puoi cambiare il gruppo quando pianifichi la sessione."
            : "Li cambia solo il responsabile della posizione o un amministratore."
        }
      >
        <div data-demo-target="phase-interviewers">
          {canEditInterviewers ? (
            <DirectoryUsersField<PhasePreparationFormData>
              control={control}
              name="interviewerIds"
              ariaLabel="Intervistatori predefiniti"
              initialUsers={users}
              canSearchDirectory
              placeholder="Scegli o cerca dipendenti Spindox..."
              showClear
            />
          ) : (
            names.join(", ")
          )}
        </div>
      </WorkSection>
      <ActionBar
        hint={
          isDirty && (
            <span className="font-medium text-warning">
              Modifiche non salvate
            </span>
          )
        }
      >
        <Button
          type="button"
          variant="outline"
          onClick={cancel}
          disabled={isSaving || isGenerating}
        >
          Annulla
        </Button>
        <Button
          type="submit"
          data-demo-target="phase-save-preparation"
          disabled={isSaving}
        >
          {isSaving && <Loader2 className="size-4 animate-spin" />}
          {isSaving ? "Salvataggio..." : "Salva la preparazione"}
        </Button>
      </ActionBar>
    </>
  );

  return (
    <div className="flex min-w-0 flex-[999_1_36rem] flex-col gap-4">
      {renderStatus()}
      {editing ? (
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="flex flex-col gap-4"
          noValidate
        >
          <input type="hidden" {...register("positionPhaseId")} />
          <input
            type="hidden"
            {...register("version", { valueAsNumber: true })}
          />
          {renderEditing()}
        </form>
      ) : (
        renderReading()
      )}
      {exerciseSectionProps && (
        <PhaseExerciseSection
          {...exerciseSectionProps}
          canPrepare={canPrepare}
          editing={editing}
          hasUnsavedPreparation={isDirty}
        />
      )}
    </div>
  );
}
