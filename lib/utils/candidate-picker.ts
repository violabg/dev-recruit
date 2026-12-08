import { fullName } from "@/lib/presentation/person";
import type { CandidatePickerOption } from "@/lib/data/candidates";
import type { ApplicationStage } from "@/lib/prisma/client";

export type CandidatePickerEligibility =
  | { status: "eligible" }
  | { status: "already_in_position"; stage: ApplicationStage };

export type CandidatePickerFilters = {
  search: string;
  /** "all" or a position id */
  otherPositionId: string;
  stage: ApplicationStage | "all";
  hideDoNotContact: boolean;
  sort: "newest" | "name";
};

export const DEFAULT_CANDIDATE_PICKER_FILTERS: CandidatePickerFilters = {
  search: "",
  otherPositionId: "all",
  stage: "all",
  hideDoNotContact: true,
  sort: "name",
};

/**
 * Whether the candidate can be associated with the position: not when the
 * candidate already has an application for it. The server enforces the same
 * rule.
 */
export function getCandidatePickerEligibility(
  option: CandidatePickerOption,
  positionId: string
): CandidatePickerEligibility {
  const current = option.applications.find((a) => a.positionId === positionId);

  if (current) {
    return { status: "already_in_position", stage: current.stage };
  }

  return { status: "eligible" };
}

/** Applies the picker filters and sort; returns a new array. */
export function filterCandidatePickerOptions(
  options: CandidatePickerOption[],
  filters: CandidatePickerFilters
): CandidatePickerOption[] {
  const q = filters.search.trim().toLowerCase();

  const filtered = options.filter((option) => {
    if (q !== "") {
      const matches =
        fullName(option).toLowerCase().includes(q) ||
        `${option.lastName} ${option.firstName}`.toLowerCase().includes(q) ||
        option.email.toLowerCase().includes(q);
      if (!matches) return false;
    }

    if (
      filters.otherPositionId !== "all" &&
      !option.applications.some(
        (a) => a.positionId === filters.otherPositionId
      )
    ) {
      return false;
    }

    if (
      filters.stage !== "all" &&
      !option.applications.some((a) => a.stage === filters.stage)
    ) {
      return false;
    }

    if (filters.hideDoNotContact && option.doNotContact) {
      return false;
    }

    return true;
  });

  if (filters.sort === "newest") {
    return [...filtered].sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
    );
  }

  return [...filtered].sort(
    (a, b) =>
      a.lastName.localeCompare(b.lastName, "it") ||
      a.firstName.localeCompare(b.firstName, "it")
  );
}

/** Toast text after a successful association. */
export function formatAssociationSummary(
  createdCount: number,
  reopenedCount: number
): string {
  if (createdCount === 0 && reopenedCount === 0) {
    return "Nessun nuovo candidato: erano già in selezione";
  }

  const created =
    createdCount === 1
      ? "1 candidato associato"
      : `${createdCount} candidati associati`;

  if (reopenedCount > 0) {
    const reopened =
      reopenedCount === 1
        ? "1 candidatura riaperta"
        : `${reopenedCount} candidature riaperte`;
    return `${created}, ${reopened}`;
  }

  return created;
}
