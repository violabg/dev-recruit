"use client";

import {
  UrlResetButton,
  UrlSearchInput,
  UrlSelectFilter,
  type FilterOption,
} from "@/components/url-filters";
import { useUrlParams } from "@/hooks/use-url-params";
import { ArrowUpDown, Briefcase } from "lucide-react";
import { Suspense, type ReactNode } from "react";

const ALL_LEVELS = "Tutti i livelli";

const sortOptions: FilterOption[] = [
  { value: "newest", label: "Più recenti" },
  { value: "oldest", label: "Più vecchi" },
  { value: "a-z", label: "A-Z" },
  { value: "z-a", label: "Z-A" },
];

/** Search, sort, level and position filters of the exercises list. */
export const SearchAndFilterExercises = ({
  levelsOptions,
  positionItems = [],
}: {
  levelsOptions: ReactNode;
  positionItems?: FilterOption[];
}) => {
  const { get } = useUrlParams();
  const hasActiveFilters = Boolean(
    get("search") || get("filter") || get("positionId"),
  );

  return (
    <div className="flex @[800px]:flex-row flex-col gap-4">
      <UrlSearchInput placeholder="Cerca esercizio..." />
      <div className="flex flex-wrap gap-2">
        <UrlSelectFilter
          param="sort"
          defaultValue="newest"
          icon={ArrowUpDown}
          ariaLabel="Ordina esercizi"
          options={sortOptions}
        />
        <UrlSelectFilter
          param="filter"
          defaultValue={ALL_LEVELS}
          icon={Briefcase}
          ariaLabel="Livello di esperienza"
          options={[{ value: ALL_LEVELS, label: ALL_LEVELS }]}
        >
          <Suspense fallback={null}>{levelsOptions}</Suspense>
        </UrlSelectFilter>
        <UrlSelectFilter
          param="positionId"
          defaultValue="all"
          icon={Briefcase}
          ariaLabel="Posizione"
          options={[
            { value: "all", label: "Tutte le posizioni" },
            ...positionItems,
          ]}
        />
        <UrlResetButton active={hasActiveFilters} />
      </div>
    </div>
  );
};
