"use client";

import { ChoicePills } from "@/components/ui/choice-pills";
import { ActionBar, WorkSection } from "@/components/work-section";
import { useState } from "react";
import { confirmDialog } from "@/components/ui/confirm-dialog";
import { ExerciseEvaluation, type ScoringAttempt } from "./exercise-evaluation";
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
  DateField,
  InputField,
  NumberField,
  SelectField,
  TextareaField,
} from "@/components/ui/rhf-inputs";
import {
  saveSessionFeedbackDraftAction,
  submitSessionFeedbackAction,
} from "@/lib/actions/session-feedback";
import type { EngagementType } from "@/lib/prisma/client";
import type { AnswerEvaluations } from "@/lib/schemas/evaluation";
import {
  sessionFeedbackFormSchema,
  type SaveSessionFeedbackInput,
} from "@/lib/schemas";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { Controller, useFieldArray, useForm } from "react-hook-form";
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
  attempt,
  exerciseScores,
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
  attempt?: ScoringAttempt | null;
  /** The viewer's own saved points of the exercise */
  exerciseScores?: AnswerEvaluations | null;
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
  const [scoresDirty, setScoresDirty] = useState(false);
  const unsavedPoints = scoresDirty;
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
    form.handleSubmit(async (values) => {
      if (submit && unsavedPoints) {
        const confirmed = await confirmDialog({
          title: "Inviare senza salvare i punti?",
          description:
            "I punti inseriti andranno persi e dopo l’invio non si modificano più. Per salvarli, torna all’esercizio e scegli «Salva i miei punti».",
          confirmLabel: "Invia senza punti",
          cancelLabel: "Torna alla valutazione",
          agentConfirm: "Inviare i riscontri e perdere i punti non salvati?",
        });
        if (!confirmed) return;
      }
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
      <div
        className={
          attempt ? "grid items-start gap-4 @5xl/page:grid-cols-2" : undefined
        }
      >
        {attempt && (
          <ExerciseEvaluation
            key={attempt.id}
            sessionId={sessionId}
            editable
            attempt={attempt}
            ownScores={exerciseScores ?? null}
            onDirtyChange={setScoresDirty}
          />
        )}
        <div className="flex min-w-0 flex-col gap-4">
          <WorkSection
            title="Il tuo riscontro"
            tone="active"
            description={
              hasExercise
                ? "L’esito è il tuo giudizio sull’esercizio, indipendente dal punteggio."
                : undefined
            }
          >
            {hasExercise && (
              <Controller
                control={form.control}
                name="exerciseOutcome"
                render={({ field }) => (
                  <div className="space-y-2">
                    <p className="font-semibold">
                      Esito dell&apos;esercizio{" "}
                      <span className="font-normal text-muted-foreground">
                        (obbligatorio per inviare)
                      </span>
                    </p>
                    <ChoicePills
                      label="Esito dell'esercizio"
                      options={OUTCOME_OPTIONS}
                      name={field.name}
                      value={field.value ?? null}
                      onChange={field.onChange}
                      required
                    />
                  </div>
                )}
              />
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
                form.setValue(
                  "notes",
                  `${current}${current ? " " : ""}${text}`,
                  {
                    shouldDirty: true,
                  },
                );
              }}
            />
          </WorkSection>
          {groups.checklist.length > 0 && (
            <WorkSection title={SESSION_ITEM_GROUPS.checklist}>
              {renderRows(groups.checklist)}
            </WorkSection>
          )}
        </div>
      </div>
      {(groups.phaseQuestions.length > 0 ||
        groups.sessionQuestions.length > 0) && (
        <WorkSection title={SESSION_ITEM_GROUPS.questions}>
          <div className="grid items-start gap-4 @5xl/page:has-[>:nth-child(2)]:grid-cols-2">
            {groups.phaseQuestions.length > 0 && (
              <div className="flex flex-col gap-2">
                <h3 className="font-display text-base font-semibold text-heading">
                  {phaseQuestionsLabel(phaseName)}
                </h3>
                {renderRows(groups.phaseQuestions)}
              </div>
            )}
            {groups.sessionQuestions.length > 0 && (
              <div className="flex flex-col gap-2">
                <h3 className="font-display text-base font-semibold text-heading">
                  {sessionQuestionsLabel(candidateFirstName)}
                </h3>
                {renderRows(groups.sessionQuestions)}
              </div>
            )}
          </div>
        </WorkSection>
      )}

      <WorkSection
        title="Informazioni pratiche"
        description="Compila solo i dati emersi durante la call."
      >
        <div className="grid gap-4 @2xl/page:grid-cols-2 @5xl/page:grid-cols-3">
          <NumberField
            control={form.control}
            name="practicalInfo.expectedCompensation"
            label={compensationLabel(engagementType)}
            min={0}
          />
          <InputField
            control={form.control}
            name="practicalInfo.noticePeriod"
            label="Preavviso"
          />
          <DateField
            control={form.control}
            name="practicalInfo.availableFrom"
            label="Disponibile dal"
            emptyValue={undefined}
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
        </div>
      </WorkSection>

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

      <ActionBar
        hint={
          <>
            {unsavedPoints && (
              <strong className="block text-warning">
                Punti non salvati · Salva i miei punti
              </strong>
            )}
            {form.formState.isDirty && (
              <strong className="block text-warning">
                Modifiche non salvate
              </strong>
            )}
            Dopo l&apos;invio i riscontri non sono più modificabili. Li vedranno
            il responsabile e i colleghi che hanno già inviato i propri.
          </>
        }
      >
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
          data-agent-confirm="Inviare i riscontri? Dopo l’invio non potrai modificarli."
          onClick={() => save(true)}
        >
          Invia
        </Button>
      </ActionBar>
    </form>
  );
}
