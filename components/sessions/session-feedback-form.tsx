"use client";

import { DictationButton } from "@/components/sessions/dictation-button";
import { compensationLabel, EXERCISE_OUTCOME_LABEL } from "@/components/sessions/session-presentation";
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
import { errorMessage, unwrap } from "@/lib/utils/action-result";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import { toast } from "sonner";
import { useTransition } from "react";
import type { z } from "zod";

type FeedbackItem = {
  id: string;
  text: string;
  checked: boolean;
  note: string | null;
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
  items,
  notes,
  exerciseOutcome,
  practicalInfo,
}: {
  sessionId: string;
  sessionStatus: string;
  hasExercise: boolean;
  engagementType: EngagementType;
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
  const [isPending, startTransition] = useTransition();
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
      startTransition(async () => {
        try {
          const input = { sessionId, ...values } as SaveSessionFeedbackInput;
          if (submit) {
            unwrap(await submitSessionFeedbackAction(input));
            toast.success("Riscontri inviati");
          } else {
            unwrap(await saveSessionFeedbackDraftAction(input));
            toast.success("Bozza salvata");
          }
          router.refresh();
        } catch (error) {
          toast.error(errorMessage(error));
        }
      });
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

  return (
    <form className="flex flex-col gap-4" noValidate>
      <ul className="flex flex-col gap-3">
        {fields.map((field, index) => (
          <li key={field.fieldKey} className="flex flex-col gap-2 rounded-lg border p-3">
            <CheckboxField
              control={form.control}
              name={`items.${index}.checked`}
              label={items[index]?.text ?? "Voce"}
            />
            <TextareaField
              control={form.control}
              name={`items.${index}.note`}
              label="Nota"
              maxLength={4000}
            />
            <DictationButton
              onText={(text) => {
                const current = form.getValues(`items.${index}.note`) ?? "";
                form.setValue(
                  `items.${index}.note`,
                  `${current}${current ? " " : ""}${text}`,
                  { shouldDirty: true },
                );
              }}
            />
          </li>
        ))}
      </ul>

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
