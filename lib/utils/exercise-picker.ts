import { getPositionStatusPresentation } from "@/components/positions/position-status";
import type { ExercisePickerOption } from "@/lib/data/exercises";
import type { QuestionType } from "@/lib/prisma/client";

export type ExercisePickerFilters = {
  search: string;
  /** "all" or a position id */
  positionId: string;
  /** exercise must contain at least one question of EACH listed type; [] = no filter */
  questionTypes: QuestionType[];
  /** "all" or an experienceLevel value */
  level: string;
  sort: "newest" | "title";
};

export const DEFAULT_EXERCISE_PICKER_FILTERS: ExercisePickerFilters = {
  search: "",
  positionId: "all",
  questionTypes: [],
  level: "all",
  sort: "newest",
};

type PickerItem = { value: string; label: string };

/** Exercises that can be added: the ones of this position are never offered. */
export function getAddableExerciseOptions(
  options: ExercisePickerOption[],
  positionId: string
): ExercisePickerOption[] {
  return options.filter((option) => option.position.id !== positionId);
}

/** Applies the picker filters and sort; returns a new array. */
export function filterExercisePickerOptions(
  options: ExercisePickerOption[],
  filters: ExercisePickerFilters
): ExercisePickerOption[] {
  const q = filters.search.trim().toLowerCase();

  const filtered = options.filter(
    (option) =>
      (q === "" || option.title.toLowerCase().includes(q)) &&
      (filters.positionId === "all" ||
        option.position.id === filters.positionId) &&
      filters.questionTypes.every((type) =>
        option.questionTypes.includes(type)
      ) &&
      (filters.level === "all" ||
        option.position.experienceLevel === filters.level)
  );

  if (filters.sort === "title") {
    return [...filtered].sort((a, b) => a.title.localeCompare(b.title, "it"));
  }

  return [...filtered].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
  );
}

/**
 * Owning-position filter items: the positions of the offered exercises, any
 * status; draft and closed ones carry their status label.
 */
export function getExercisePickerPositionItems(
  options: ExercisePickerOption[]
): PickerItem[] {
  const positions = new Map<string, ExercisePickerOption["position"]>();
  for (const option of options) {
    positions.set(option.position.id, option.position);
  }

  const items = [...positions.values()]
    .sort((a, b) => a.title.localeCompare(b.title, "it"))
    .map((position) => ({
      value: position.id,
      label:
        position.status === "open"
          ? position.title
          : `${position.title} · ${getPositionStatusPresentation(position.status).label}`,
    }));

  return [{ value: "all", label: "Tutte le posizioni" }, ...items];
}

/** Level filter items: the experience levels of the owning positions. */
export function getExercisePickerLevelItems(
  options: ExercisePickerOption[]
): PickerItem[] {
  const levels = [
    ...new Set(
      options
        .map((option) => option.position.experienceLevel)
        .filter((level) => level !== "")
    ),
  ].sort((a, b) => a.localeCompare(b, "it"));

  return [
    { value: "all", label: "Tutti i livelli" },
    ...levels.map((level) => ({ value: level, label: level })),
  ];
}

/** Whether the position already has an exercise with the same title. */
export function hasTitleOnPosition(
  option: ExercisePickerOption,
  positionExerciseTitles: string[]
): boolean {
  const title = option.title.trim().toLowerCase();
  return positionExerciseTitles.some((t) => t.trim().toLowerCase() === title);
}

/** Toast text after a successful add. */
export function formatExerciseAddSummary(count: number): string {
  return count === 1
    ? "1 esercizio aggiunto alla posizione"
    : `${count} esercizi aggiunti alla posizione`;
}
