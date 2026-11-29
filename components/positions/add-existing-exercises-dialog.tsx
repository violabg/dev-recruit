"use client";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { upsertExerciseAction } from "@/lib/actions/exercises";
import type { ExercisePickerOption } from "@/lib/data/exercises";
import type { QuestionType } from "@/lib/prisma/client";
import type { FlexibleQuestion, SaveExerciseInput } from "@/lib/schemas";
import { errorMessage, unwrap } from "@/lib/utils/action-result";
import {
  DEFAULT_EXERCISE_PICKER_FILTERS,
  filterExercisePickerOptions,
  getExercisePickerLevelItems,
  getExercisePickerPositionItems,
  hasTitleOnPosition,
  type ExercisePickerFilters,
} from "@/lib/utils/exercise-picker";
import { getQuestionTypeLabel } from "@/lib/utils/exercise-form-utils";
import { CopyPlus, Loader2, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  Suspense,
  use,
  useId,
  useMemo,
  useState,
  useTransition,
} from "react";
import { toast } from "sonner";

/** Question types in enum order */
const QUESTION_TYPES: QuestionType[] = [
  "multiple_choice",
  "open_question",
  "code_snippet",
  "behavioral_scenario",
];

const SORT_ITEMS = [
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
export function AddExistingExercisesDialog({
  positionPhaseId,
  exercisesPromise,
  positionExerciseTitles = [],
}: AddExistingExercisesDialogProps) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={<Button type="button" variant="outline" size="sm" />}
      >
        <CopyPlus className="mr-1 size-4" />
        Copia un esercizio esistente
      </DialogTrigger>
      <DialogContent className="flex flex-col sm:max-w-2xl max-h-[85vh] overflow-hidden">
        <DialogHeader>
          <DialogTitle>Copia un esercizio esistente</DialogTitle>
          <DialogDescription>
            Scegli l&apos;esercizio da copiare in questa fase: viene aggiunto come
            copia indipendente dall&apos;originale.
          </DialogDescription>
        </DialogHeader>

        <Suspense
          fallback={
            <div className="flex flex-col gap-2 py-2">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          }
        >
          <AddExistingExercisesContent
            positionPhaseId={positionPhaseId}
            exercisesPromise={exercisesPromise}
            positionExerciseTitles={positionExerciseTitles}
            onClose={() => setOpen(false)}
          />
        </Suspense>
      </DialogContent>
    </Dialog>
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
  const all = use(exercisesPromise);
  const options = useMemo(() => all, [all]);
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [filters, setFilters] = useState<ExercisePickerFilters>(
    DEFAULT_EXERCISE_PICKER_FILTERS,
  );
  const [selected, setSelected] = useState<string | null>(null);
  const ids = {
    search: useId(),
    position: useId(),
    level: useId(),
    sort: useId(),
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

  const levelItems = useMemo(() => getExercisePickerLevelItems(options), [options]);

  const updateFilters = (patch: Partial<ExercisePickerFilters>) =>
    setFilters((current) => ({ ...current, ...patch }));

  const toggleQuestionType = (type: QuestionType, checked: boolean) =>
    setFilters((current) => {
      const chosen = new Set(current.questionTypes);
      if (checked) chosen.add(type);
      else chosen.delete(type);
      return {
        ...current,
        questionTypes: QUESTION_TYPES.filter((t) => chosen.has(t)),
      };
    });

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

    startTransition(async () => {
      try {
        unwrap(await upsertExerciseAction(copyInput(option)));
        toast.success("Esercizio aggiunto alla fase");
        setSelected(null);
        onClose();
        router.refresh();
      } catch (error) {
        toast.error(errorMessage(error));
      }
    });
  };

  return (
    <>
      <div className="gap-3 grid grid-cols-1 sm:grid-cols-2 py-2">
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor={ids.search}>Cerca</Label>
          <div className="relative">
            <Search className="top-1/2 left-3 absolute size-4 text-muted-foreground -translate-y-1/2" />
            <Input
              id={ids.search}
              placeholder="Cerca per titolo..."
              value={filters.search}
              onChange={(event) => updateFilters({ search: event.target.value })}
              className="pl-9"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label id={ids.position}>Posizione</Label>
          <Select
            items={positionItems}
            value={filters.positionId}
            onValueChange={(value) =>
              updateFilters({ positionId: value ?? "all" })
            }
          >
            <SelectTrigger className="w-full" aria-labelledby={ids.position}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {positionItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label id={ids.level}>Livello</Label>
          <Select
            items={levelItems}
            value={filters.level}
            onValueChange={(value) => updateFilters({ level: value ?? "all" })}
          >
            <SelectTrigger className="w-full" aria-labelledby={ids.level}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {levelItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label id={ids.sort}>Ordina</Label>
          <Select
            items={SORT_ITEMS}
            value={filters.sort}
            onValueChange={(value) =>
              updateFilters({
                sort: (value ?? "newest") as ExercisePickerFilters["sort"],
              })
            }
          >
            <SelectTrigger className="w-full" aria-labelledby={ids.sort}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORT_ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label id={ids.questionTypes}>Tipi di domanda</Label>
          <div
            role="group"
            aria-labelledby={ids.questionTypes}
            aria-describedby={ids.questionTypesHint}
            className="flex flex-wrap items-center gap-x-4 gap-y-2"
          >
            {QUESTION_TYPES.map((type) => {
              const checkboxId = `${typeIdPrefix}-${type}`;
              return (
                <div key={type} className="flex items-center gap-2">
                  <Checkbox
                    id={checkboxId}
                    checked={filters.questionTypes.includes(type)}
                    onCheckedChange={(checked) =>
                      toggleQuestionType(type, checked)
                    }
                  />
                  <Label htmlFor={checkboxId} className="font-normal">
                    {getQuestionTypeLabel(type)}
                  </Label>
                </div>
              );
            })}
          </div>
          <p
            id={ids.questionTypesHint}
            className="text-muted-foreground text-xs"
          >
            Mostra gli esercizi che contengono tutti i tipi scelti
          </p>
        </div>
      </div>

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

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Annulla
        </Button>
        <Button
          type="button"
          onClick={handleSubmit}
          disabled={!selected || isPending}
        >
          {isPending && <Loader2 className="mr-1 size-4 animate-spin" />}
          Aggiungi
        </Button>
      </DialogFooter>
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
