"use client";

import { ChoicePills } from "@/components/ui/choice-pills";
import { ActionBar, WorkSection } from "@/components/work-section";
import { StatusLine } from "@/components/status-line";
import { useEffect, useRef, useState } from "react";
import {
  ExerciseEvaluation,
  type ScoresHandle,
  type ScoringAttempt,
} from "./exercise-evaluation";
import { SaveStatus } from "./save-status";
import { practicalFacts } from "./submitted-feedbacks";
import { useAction } from "@/hooks/use-action";
import { useFeedbackAutosave } from "@/hooks/use-feedback-autosave";
import { CompleteSessionButton } from "@/components/sessions/complete-session-button";
import { noteActionsFooter } from "@/components/notes/note-actions";
import {
  ADVANCE_OPINION_LABEL,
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
import type { EngagementType } from "@/lib/db-types";
import type { AnswerPoints, AnswerProposals } from "@/lib/schemas/evaluation";
import {
  ADVANCE_OPINION_VALUES,
  EXERCISE_OUTCOME_VALUES,
  sessionFeedbackFormSchema,
  type AdvanceOpinion,
  type ExerciseOutcome,
  type PracticalInfo,
} from "@/lib/schemas";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import type { z } from "zod";

type FeedbackItem = {
  id: string;
  text: string;
  checked: boolean;
  note: string | null;
  source: SessionItemSource;
  kind: SessionItemKind;
};

type FormInput = z.input<typeof sessionFeedbackFormSchema>;

const OPINION_OPTIONS = ADVANCE_OPINION_VALUES.map((value) => ({
  value,
  label: ADVANCE_OPINION_LABEL[value],
}));

const OUTCOME_OPTIONS = EXERCISE_OUTCOME_VALUES.map((value) => ({
  value,
  label: EXERCISE_OUTCOME_LABEL[value],
}));

const toField = (item: FeedbackItem) => ({
  id: item.id,
  checked: item.checked,
  note: item.note ?? undefined,
});

/**
 * Closes one's own feedback: the opinion and the exercise outcome are asked,
 * the notes taken during the call are already there to read again. Everything
 * is saved as it changes, so the only button left is the one that sends.
 */
export function SessionFeedbackForm({
  sessionId,
  sessionStatus,
  hasExercise,
  attempt,
  exerciseScores,
  exerciseProposals,
  engagementType,
  phaseName,
  candidateFirstName,
  ownerName,
  hasColleagues = false,
  items,
  notes,
  opinion,
  exerciseOutcome,
  practicalInfo,
}: {
  sessionId: string;
  sessionStatus: string;
  hasExercise: boolean;
  attempt?: ScoringAttempt | null;
  /** The viewer's own saved points of the exercise */
  exerciseScores?: AnswerPoints | null;
  /** The AI's proposals the viewer asked for */
  exerciseProposals?: AnswerProposals | null;
  engagementType: EngagementType;
  phaseName: string;
  candidateFirstName: string;
  /** Who decides on the application, "tu" when it is the viewer */
  ownerName: string;
  /** Somebody else is on the panel */
  hasColleagues?: boolean;
  items: FeedbackItem[];
  notes: string | null;
  opinion: AdvanceOpinion | null;
  exerciseOutcome: ExerciseOutcome | null;
  practicalInfo: PracticalInfo | null;
}) {
  const scores = useRef<ScoresHandle>(null);
  const [editingNotes, setEditingNotes] = useState(
    () => !items.some((item) => item.checked || item.note),
  );
  const [editingPractical, setEditingPractical] = useState(false);
  const { run, isPending } = useAction();
  const form = useForm<
    FormInput,
    unknown,
    z.infer<typeof sessionFeedbackFormSchema>
  >({
    resolver: zodResolver(sessionFeedbackFormSchema),
    defaultValues: {
      items: items.map(toField),
      notes: notes ?? "",
      opinion: opinion ?? undefined,
      exerciseOutcome: exerciseOutcome ?? undefined,
      practicalInfo: practicalInfo ?? undefined,
    },
  });
  const { control, subscribe, trigger } = form;
  const { fields, append } = useFieldArray({
    control,
    name: "items",
    keyName: "fieldKey",
  });

  const { status, schedule, flush } = useFeedbackAutosave<FormInput>(
    async (values) => {
      const parsed = sessionFeedbackFormSchema.safeParse(values);
      if (!parsed.success) {
        await trigger();
        throw new Error("Controlla i campi evidenziati");
      }
      const result = await saveSessionFeedbackDraftAction({
        sessionId,
        ...parsed.data,
      });
      if (!result.success) throw new Error(result.error);
    },
  );
  useEffect(
    () =>
      subscribe({
        formState: { values: true },
        callback: ({ values, name }) => {
          if (name) schedule(structuredClone(values));
        },
      }),
    [subscribe, schedule],
  );

  // A question a panel member adds arrives with the refresh: append it, keep the local edits
  useEffect(() => {
    const known = new Set(form.getValues("items").map((item) => item.id));
    const added = items.filter((item) => !known.has(item.id));
    if (added.length > 0) append(added.map(toField), { shouldFocus: false });
  }, [items, append, form]);

  const values = useWatch({ control });
  const missing = [
    hasExercise && !values.exerciseOutcome && "com’è andato l’esercizio",
    !values.opinion && "se andresti avanti",
  ].filter(Boolean);
  const inProgress = sessionStatus === "in_progress";

  /** Text and points, before sending or ending the session */
  const saveAll = async () =>
    (await flush()) && ((await scores.current?.save()) ?? true);

  const send = () =>
    form.handleSubmit((input) =>
      run(
        async () =>
          (await saveAll())
            ? submitSessionFeedbackAction({ sessionId, ...input })
            : {
                success: false as const,
                error: "Riscontro non salvato. Riprova prima di inviare.",
              },
        { success: "Riscontri inviati" },
      ),
    )();

  const byId = new Map(items.map((item) => [item.id, item]));
  const rows = fields.flatMap((field, index) => {
    const item = byId.get(field.id);
    return item
      ? [
          {
            fieldKey: field.fieldKey,
            index,
            text: item.text,
            source: item.source,
            kind: item.kind,
          },
        ]
      : [];
  });
  const groups = groupSessionItems(rows);
  const noteGroups = [
    {
      title: SESSION_ITEM_GROUPS.checklist,
      missing: "Non verificato",
      rows: groups.checklist,
    },
    {
      title: phaseQuestionsLabel(phaseName),
      missing: "Non fatta",
      rows: groups.phaseQuestions,
    },
    {
      title: sessionQuestionsLabel(candidateFirstName),
      missing: "Non fatta",
      rows: groups.sessionQuestions,
    },
  ].filter((group) => group.rows.length > 0);

  const facts = practicalFacts(
    (values.practicalInfo as PracticalInfo | undefined) ?? null,
    engagementType,
  );

  const outcome = hasExercise && (
    <div className="flex flex-col gap-2 border-t pt-4">
      <p className="font-semibold text-heading">
        Com&apos;è andato l&apos;esercizio?
      </p>
      <p className="text-muted-foreground">
        È il tuo giudizio, indipendente dai punti.
        {hasColleagues &&
          " I punti e i riscontri dei colleghi compaiono dopo il tuo invio."}
      </p>
      <Controller
        control={control}
        name="exerciseOutcome"
        render={({ field }) => (
          <ChoicePills
            label="Esito dell'esercizio"
            options={OUTCOME_OPTIONS}
            name={field.name}
            value={field.value ?? null}
            onChange={field.onChange}
            required
          />
        )}
      />
    </div>
  );

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => event.preventDefault()}
    >
      {inProgress ? (
        <StatusLine
          tone="waiting"
          lead="La sessione è ancora in corso"
          actions={
            <CompleteSessionButton
              sessionId={sessionId}
              variant="outline"
              size="sm"
              beforeComplete={saveAll}
            />
          }
        >
          puoi già compilare il riscontro, ma per inviarlo devi prima terminarla
        </StatusLine>
      ) : (
        <StatusLine
          tone="turn"
          lead={missing.length > 0 ? "Tocca a te" : "Tutto pronto"}
        >
          {missing.length > 0
            ? `per inviare indica ${missing.join(" e ")}`
            : "rileggi e invia"}
        </StatusLine>
      )}

      {attempt ? (
        <ExerciseEvaluation
          key={attempt.id}
          sessionId={sessionId}
          editable
          attempt={attempt}
          ownScores={exerciseScores ?? null}
          ownProposals={exerciseProposals ?? null}
          saveRef={scores}
        >
          {outcome}
        </ExerciseEvaluation>
      ) : (
        hasExercise && (
          <WorkSection title="Esercizio" tone="exercise">
            {outcome}
          </WorkSection>
        )
      )}

      <WorkSection
        title="Andresti avanti con questa persona?"
        tone="active"
        description={
          ownerName === "tu"
            ? "È il tuo parere sul colloquio. La decisione la prendi dopo, dalla candidatura."
            : `È il tuo parere. La decisione resta a ${ownerName}.`
        }
      >
        <Controller
          control={control}
          name="opinion"
          render={({ field }) => (
            <ChoicePills
              label="Andresti avanti"
              options={OPINION_OPTIONS}
              name={field.name}
              value={field.value ?? null}
              onChange={field.onChange}
              required
            />
          )}
        />
        <TextareaField
          control={control}
          name="notes"
          label="Perché, in due righe (facoltativo)"
          maxLength={8000}
          footer={noteActionsFooter}
        />
      </WorkSection>

      {noteGroups.length > 0 && (
        <WorkSection
          title="I tuoi appunti"
          description="Presi durante la call: sono già nel riscontro."
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-expanded={editingNotes}
              onClick={() => setEditingNotes((open) => !open)}
            >
              {editingNotes ? "Fatto" : "Correggi"}
            </Button>
          }
        >
          {noteGroups.map((group) => (
            <div key={group.title} className="flex flex-col gap-2">
              <h3 className="font-display text-base font-semibold text-heading">
                {group.title}
              </h3>
              <ul
                className={
                  editingNotes ? "flex flex-col gap-3" : "flex flex-col divide-y"
                }
              >
                {group.rows.map(({ fieldKey, index, text }) =>
                  editingNotes ? (
                    <li
                      key={fieldKey}
                      className="flex flex-col gap-2 rounded-lg border p-3"
                    >
                      <CheckboxField
                        control={control}
                        name={`items.${index}.checked`}
                        label={text}
                      />
                      <TextareaField
                        control={control}
                        name={`items.${index}.note`}
                        label="Nota"
                        aria-label={`Nota: ${text}`}
                        maxLength={4000}
                        footer={noteActionsFooter}
                      />
                    </li>
                  ) : (
                    <NoteRow
                      key={fieldKey}
                      text={text}
                      checked={values.items?.[index]?.checked ?? false}
                      note={values.items?.[index]?.note}
                      missing={group.missing}
                    />
                  ),
                )}
              </ul>
            </div>
          ))}
        </WorkSection>
      )}

      <WorkSection
        title="Informazioni pratiche"
        description={
          facts.length > 0
            ? facts.join(" · ")
            : "Solo se sono emerse durante la call."
        }
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-expanded={editingPractical}
            onClick={() => setEditingPractical((open) => !open)}
          >
            {editingPractical
              ? "Fatto"
              : facts.length > 0
                ? "Correggi"
                : "Aggiungi"}
          </Button>
        }
      >
        {editingPractical && (
          <div className="grid gap-4 @2xl/page:grid-cols-2 @5xl/page:grid-cols-3">
            <NumberField
              control={control}
              name="practicalInfo.expectedCompensation"
              label={compensationLabel(engagementType)}
              min={0}
            />
            <InputField
              control={control}
              name="practicalInfo.noticePeriod"
              label="Preavviso"
            />
            <DateField
              control={control}
              name="practicalInfo.availableFrom"
              label="Disponibile dal"
              emptyValue={undefined}
            />
            <SelectField
              control={control}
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
              control={control}
              name="practicalInfo.location"
              label="Luogo"
            />
          </div>
        )}
      </WorkSection>

      <ActionBar
        hint={
          <>
            <SaveStatus status={status} onRetry={() => void flush()} />
            Dopo l&apos;invio non si modifica più. Lo leggono il responsabile e i
            colleghi che hanno già inviato il proprio.
          </>
        }
      >
        <Button
          type="button"
          disabled={
            isPending || missing.length > 0 || sessionStatus !== "completed"
          }
          data-agent-confirm="Inviare i riscontri? Dopo l’invio non potrai modificarli."
          onClick={() => void send()}
        >
          Invia
        </Button>
      </ActionBar>
    </form>
  );
}

/** One item as it was noted during the call, to read again. */
function NoteRow({
  text,
  checked,
  note,
  missing,
}: {
  text: string;
  checked: boolean;
  note?: string;
  missing: string;
}) {
  return (
    <li className="flex gap-2 py-2">
      <span
        aria-hidden
        className={`w-4 shrink-0 ${checked ? "font-bold text-success" : "text-warning"}`}
      >
        {checked ? "✓" : "–"}
      </span>
      <div className="min-w-0">
        <p>{text}</p>
        <p className="whitespace-pre-wrap text-muted-foreground">
          {[!checked && missing, note].filter(Boolean).join(" · ") ||
            "Sì, senza nota"}
        </p>
      </div>
    </li>
  );
}
