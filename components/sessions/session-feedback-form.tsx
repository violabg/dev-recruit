"use client";

import { useAction } from "@/hooks/use-action";
import { CompleteSessionButton } from "@/components/sessions/complete-session-button";
import { DictationButton } from "@/components/sessions/dictation-button";
import {
  compensationLabel,
  EXERCISE_OUTCOME_LABEL,
  groupSessionItems,
  phaseQuestionsLabel,
  SESSION_ITEM_GROUPS,
  sessionQuestionsLabel,
  type SessionItemKind,
  type SessionItemSource,
} from "@/lib/presentation/session";
import { Button } from "@/components/ui/button";
import {
  CheckboxField,
  InputField,
  SelectField,
  TextareaField,
} from "@/components/ui/rhf-inputs";
import {
  saveSessionFeedbackDraftAction,
  submitSessionFeedbackAction,
} from "@/lib/actions/session-feedback";
import type { EngagementType } from "@/lib/prisma/client";
import {
  sessionFeedbackFormSchema,
  type SaveSessionFeedbackInput,
} from "@/lib/schemas";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import type { z } from "zod";

type FeedbackItem = {
  id: string;
  text: string;
  checked: boolean;
  note: string | null;
  source: SessionItemSource;
  kind: SessionItemKind;
};

const OUTCOME_OPTIONS = (
  ["positive", "partial", "negative", "not_taken"] as const
).map((value) => ({ value, label: EXERCISE_OUTCOME_LABEL[value] }));

/** Feedback form: items, notes, exercise outcome and practical information. */
export function SessionFeedbackForm({
  sessionId,
  sessionStatus,
  hasExercise,
  engagementType,
  phaseName,
  candidateFirstName,
  items,
  notes,
  exerciseOutcome,
  practicalInfo,
}: {
  sessionId: string;
  sessionStatus: string;
  hasExercise: boolean;
  engagementType: EngagementType;
  phaseName: string;
  candidateFirstName: string;
  items: FeedbackItem[];
  notes: string | null;
  exerciseOutcome: "positive" | "partial" | "negative" | "not_taken" | null;
  practicalInfo: {
    expectedCompensation?: number;
    noticePeriod?: string;
    availableFrom?: string;
    workMode?: "onsite" | "hybrid" | "remote";
    location?: string;
  } | null;
}) {
  const router = useRouter();
  const { run, isPending } = useAction();
  const form = useForm<
    z.input<typeof sessionFeedbackFormSchema>,
    unknown,
    z.infer<typeof sessionFeedbackFormSchema>
  >({
    resolver: zodResolver(sessionFeedbackFormSchema),
    values: {
      items: items.map((item) => ({
        id: item.id,
        checked: item.checked,
        note: item.note ?? undefined,
      })),
      notes: notes ?? "",
      exerciseOutcome: exerciseOutcome ?? undefined,
      practicalInfo: practicalInfo ?? undefined,
    },
  });
  const { fields } = useFieldArray({
    control: form.control,
    name: "items",
    keyName: "fieldKey",
  });

  const save = (submit: boolean) =>
    form.handleSubmit((values) => {
      const input = { sessionId, ...values } as SaveSessionFeedbackInput;
      run(
        () =>
          submit
            ? submitSessionFeedbackAction(input)
            : saveSessionFeedbackDraftAction(input),
        {
          success: submit ? "Riscontri inviati" : "Bozza salvata",
          onSuccess: () => router.refresh(),
        },
      );
    })();

  const setNumber = (
    name: "practicalInfo.expectedCompensation",
    raw: string,
  ) => {
    form.setValue(
      name,
      raw === "" ? undefined : Number(raw),
      { shouldDirty: true, shouldValidate: true },
    );
  };

  const indexedFields = fields.map((field, index) => ({
    field,
    index,
    text: items[index]?.text ?? "Voce",
    source: items[index]?.source ?? ("phase" as const),
    kind: items[index]?.kind ?? ("checklist" as const),
  }));
  const groups = groupSessionItems(indexedFields);

  const renderRows = (rows: typeof indexedFields) => (
    <ul className="flex flex-col gap-3">
      {rows.map(({ field, index, text }) => (
        <li
          key={field.fieldKey}
          className="flex flex-col gap-2 rounded-lg border p-3"
        >
          <CheckboxField
            control={form.control}
            name={`items.${index}.checked`}
            label={text}
          />
          <TextareaField
            control={form.control}
            name={`items.${index}.note`}
            label="Nota"
            aria-label={`Nota: ${text}`}
            maxLength={4000}
          />
          <DictationButton
            onText={(dictated) => {
              const current = form.getValues(`items.${index}.note`) ?? "";
              form.setValue(
                `items.${index}.note`,
                `${current}${current ? " " : ""}${dictated}`,
                { shouldDirty: true },
              );
            }}
          />
        </li>
      ))}
    </ul>
  );

  return (
    <form className="flex flex-col gap-4" noValidate>
      {groups.checklist.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-display font-semibold text-heading">
            {SESSION_ITEM_GROUPS.checklist}
          </h2>
          {renderRows(groups.checklist)}
        </section>
      )}

      {(groups.phaseQuestions.length > 0 ||
        groups.sessionQuestions.length > 0) && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display font-semibold text-heading">
            {SESSION_ITEM_GROUPS.questions}
          </h2>
          {groups.phaseQuestions.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="font-semibold text-sm">
                {phaseQuestionsLabel(phaseName)}
              </h3>
              {renderRows(groups.phaseQuestions)}
            </div>
          )}
          {groups.sessionQuestions.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="font-semibold text-sm">
                {sessionQuestionsLabel(candidateFirstName)}
              </h3>
              {renderRows(groups.sessionQuestions)}
            </div>
          )}
        </section>
      )}

      <TextareaField
        control={form.control}
        name="notes"
        label="Note"
        maxLength={8000}
      />
      <DictationButton
        onText={(text) => {
          const current = form.getValues("notes") ?? "";
          form.setValue("notes", `${current}${current ? " " : ""}${text}`, {
            shouldDirty: true,
          });
        }}
      />

      {hasExercise && (
        <SelectField
          control={form.control}
          name="exerciseOutcome"
          label="Esito dell'esercizio"
          placeholder="Scegli l'esito"
          options={OUTCOME_OPTIONS}
          required
        />
      )}

      <fieldset className="flex flex-col gap-3">
        <legend className="font-medium text-sm">Informazioni pratiche</legend>
        <InputField
          control={form.control}
          name="practicalInfo.expectedCompensation"
          label={compensationLabel(engagementType)}
          type="number"
          min={0}
          onChange={(event) =>
            setNumber("practicalInfo.expectedCompensation", event.target.value)
          }
        />
        <InputField
          control={form.control}
          name="practicalInfo.noticePeriod"
          label="Preavviso"
        />
        <InputField
          control={form.control}
          name="practicalInfo.availableFrom"
          label="Disponibile dal"
          type="date"
        />
        <SelectField
          control={form.control}
          name="practicalInfo.workMode"
          label="Modalità"
          placeholder="Scegli la modalità"
          options={[
            { value: "onsite", label: "Sede" },
            { value: "hybrid", label: "Ibrido" },
            { value: "remote", label: "Remoto" },
          ]}
        />
        <InputField
          control={form.control}
          name="practicalInfo.location"
          label="Luogo"
        />
      </fieldset>

      {form.formState.isDirty && (
        <p className="rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">
          Modifiche non salvate
        </p>
      )}

      {sessionStatus === "in_progress" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">
          <span>
            La sessione è ancora in corso: puoi salvare la bozza, ma per inviare
            i riscontri devi prima terminare la sessione.
          </span>
          <CompleteSessionButton
            sessionId={sessionId}
            variant="outline"
            size="sm"
            onSuccess={() => router.refresh()}
          />
        </div>
      )}

      <p className="text-muted-foreground text-xs">
        Dopo l&apos;invio i riscontri non sono più modificabili e diventano
        visibili al responsabile (e ai colleghi che hanno già inviato i propri).
      </p>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={isPending}
          onClick={() => save(false)}
        >
          Salva bozza
        </Button>
        <Button
          type="button"
          disabled={isPending || sessionStatus !== "completed"}
          onClick={() => save(true)}
        >
          Invia
        </Button>
      </div>
    </form>
  );
}
