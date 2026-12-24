"use client";

import { useAction } from "@/hooks/use-action";
import {
  PickerDialog,
  PickerFilters,
  PickerFooter,
  PickerSelect,
} from "@/components/positions/picker-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox, CheckboxGroup } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { upsertExerciseAction } from "@/lib/actions/exercises";
import type { ExercisePickerOption } from "@/lib/data/exercises";
import type { QuestionType } from "@/lib/db-types";
import type { FlexibleQuestion, SaveExerciseInput } from "@/lib/schemas";
import {
  DEFAULT_EXERCISE_PICKER_FILTERS,
  filterExercisePickerOptions,
  getExercisePickerLevelItems,
  getExercisePickerPositionItems,
  hasTitleOnPosition,
  type ExercisePickerFilters,
} from "@/lib/utils/exercise-picker";
import { getQuestionTypeLabel } from "@/lib/utils/exercise-form-utils";
import { CopyPlus } from "lucide-react";
import { use, useId, useMemo, useState } from "react";

/** Question types in enum order */
const QUESTION_TYPES: QuestionType[] = [
  "multiple_choice",
  "open_question",
  "code_snippet",
  "behavioral_scenario",
  "codebase",
];

const SORT_ITEMS: { value: ExercisePickerFilters["sort"]; label: string }[] = [
  { value: "newest", label: "Più recenti" },
  { value: "title", label: "Titolo A-Z" },
];

/** An exercise of the library with its questions, ready to be copied */
export type ExerciseCopyOption = ExercisePickerOption & {
  questions: FlexibleQuestion[];
};

type AddExistingExercisesDialogProps = {
  positionPhaseId: string;
  /** Every exercise with its questions, read on the server; resolved with `use()` */
  exercisesPromise: Promise<ExerciseCopyOption[]>;
  /** Titles already used in this position (title-conflict hint) */
  positionExerciseTitles?: string[];
};

/**
 * Copies one existing exercise of the library into a phase (a phase has a
 * single exercise): filters, a single-select dropdown and the confirm button.
 * The copy is independent of the original.
 */
export function AddExistingExercisesDialog(
  props: AddExistingExercisesDialogProps,
) {
  return (
    <PickerDialog
      trigger={
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-demo-target="phase-copy-exercise"
        />
      }
      triggerContent={
        <>
          <CopyPlus className="mr-1 size-4" />
          Copia un esercizio esistente
        </>
      }
      title="Copia un esercizio esistente"
      description="Scegli l'esercizio da copiare in questa fase: viene aggiunto come copia indipendente dall'originale."
    >
      {(close) => <AddExistingExercisesContent {...props} onClose={close} />}
    </PickerDialog>
  );
}

type AddExistingExercisesContentProps = AddExistingExercisesDialogProps & {
  onClose: () => void;
};

function AddExistingExercisesContent({
  positionPhaseId,
  exercisesPromise,
  positionExerciseTitles = [],
  onClose,
}: AddExistingExercisesContentProps) {
  const options = use(exercisesPromise);
  const { run, isPending } = useAction();
  const [filters, setFilters] = useState<ExercisePickerFilters>(
    DEFAULT_EXERCISE_PICKER_FILTERS,
  );
  const [selected, setSelected] = useState<string | null>(null);
  const ids = {
    questionTypes: useId(),
    questionTypesHint: useId(),
    exercise: useId(),
  };
  const typeIdPrefix = useId();

  const byId = useMemo(
    () => new Map(options.map((option) => [option.id, option])),
    [options],
  );

  const visible = useMemo(
    () => filterExercisePickerOptions(options, filters),
    [options, filters],
  );

  const allItems = useMemo(
    () => options.map((option) => ({ value: option.id, label: option.title })),
    [options],
  );

  const positionItems = useMemo(
    () => getExercisePickerPositionItems(options),
    [options],
  );

  const levelItems = useMemo(
    () => getExercisePickerLevelItems(options),
    [options],
  );

  const updateFilters = (patch: Partial<ExercisePickerFilters>) =>
    setFilters((current) => ({ ...current, ...patch }));

  const setQuestionTypes = (next: string[]) =>
    setFilters((current) => ({
      ...current,
      questionTypes: QUESTION_TYPES.filter((type) => next.includes(type)),
    }));

  const copyInput = (option: ExerciseCopyOption): SaveExerciseInput => ({
    title: option.title,
    positionPhaseId,
    timeLimit: option.timeLimit,
    // Copies carry no dbId and no favorite: each question is created fresh
    questions: option.questions.map(
      ({ dbId: _dbId, isFavorite: _isFavorite, ...question }) => question,
    ),
  });

  const handleSubmit = () => {
    const option = selected ? byId.get(selected) : undefined;
    if (!option) return;

    run(() => upsertExerciseAction(copyInput(option)), {
      success: "Esercizio aggiunto alla fase",
      onSuccess: () => {
        setSelected(null);
        onClose();
      },
    });
  };

  return (
    <>
      <PickerFilters
        search={filters.search}
        onSearchChange={(search) => updateFilters({ search })}
        placeholder="Cerca per titolo..."
      >
        <PickerSelect
          label="Posizione"
          items={positionItems}
          value={filters.positionId}
          onChange={(positionId) => updateFilters({ positionId })}
        />

        <PickerSelect
          label="Livello"
          items={levelItems}
          value={filters.level}
          onChange={(level) => updateFilters({ level })}
        />

        <PickerSelect
          label="Ordina"
          items={SORT_ITEMS}
          value={filters.sort}
          onChange={(sort) => updateFilters({ sort })}
        />

        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label id={ids.questionTypes}>Tipi di domanda</Label>
          <CheckboxGroup
            value={filters.questionTypes}
            onValueChange={setQuestionTypes}
            aria-labelledby={ids.questionTypes}
            aria-describedby={ids.questionTypesHint}
            className="flex flex-wrap items-center gap-x-4 gap-y-2"
          >
            {QUESTION_TYPES.map((type) => {
              const checkboxId = `${typeIdPrefix}-${type}`;
              return (
                <div key={type} className="flex items-center gap-2">
                  <Checkbox id={checkboxId} value={type} />
                  <Label htmlFor={checkboxId} className="font-normal">
                    {getQuestionTypeLabel(type)}
                  </Label>
                </div>
              );
            })}
          </CheckboxGroup>
          <p
            id={ids.questionTypesHint}
            className="text-muted-foreground text-xs"
          >
            Mostra gli esercizi che contengono tutti i tipi scelti
          </p>
        </div>
      </PickerFilters>

      <div className="flex flex-col gap-1.5">
        <p className="text-muted-foreground text-sm" aria-live="polite">
          {visible.length} {visible.length === 1 ? "esercizio" : "esercizi"}
        </p>
        <Label id={ids.exercise}>Esercizio</Label>
        <Select
          items={allItems}
          value={selected}
          onValueChange={(value) => setSelected(value)}
        >
          <SelectTrigger className="w-full" aria-labelledby={ids.exercise}>
            <SelectValue placeholder="Seleziona esercizio..." />
          </SelectTrigger>
          <SelectContent>
            {visible.length === 0 && (
              <p className="px-2 py-1.5 text-muted-foreground text-sm">
                Nessun esercizio trovato
              </p>
            )}
            {visible.map((option) => (
              <SelectItem key={option.id} value={option.id}>
                <ExerciseItem
                  option={option}
                  positionExerciseTitles={positionExerciseTitles}
                />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <PickerFooter
        confirmLabel="Aggiungi"
        onConfirm={handleSubmit}
        onCancel={onClose}
        isPending={isPending}
        disabled={!selected}
      />
    </>
  );
}

function ExerciseItem({
  option,
  positionExerciseTitles,
}: {
  option: ExercisePickerOption;
  positionExerciseTitles: string[];
}) {
  return (
    <>
      <div className="flex flex-col gap-0.5 min-w-0">
        <span className="truncate">{option.title}</span>
        <span className="text-muted-foreground text-xs truncate">
          {option.position.title} · {option.position.experienceLevel}
        </span>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">
            {option.questionCount} domande
          </span>
          {option.questionTypes.map((type) => (
            <span
              key={type}
              className="bg-muted px-2 py-0.5 border border-border rounded-full text-muted-foreground"
            >
              {getQuestionTypeLabel(type)}
            </span>
          ))}
          <span className="text-muted-foreground">
            {option.timeLimit
              ? `${option.timeLimit} minuti`
              : "Nessun limite di tempo"}
          </span>
          {hasTitleOnPosition(option, positionExerciseTitles) && (
            <span className="text-warning">
              Titolo già presente in questa posizione
            </span>
          )}
        </div>
      </div>
    </>
  );
}
