"use client";

import { APPLICATION_STAGE_PRESENTATION } from "@/lib/presentation/application-stage";
import {
  UrlResetButton,
  UrlSearchInput,
  UrlSelectFilter,
  type FilterOption,
} from "@/components/url-filters";
import { useUrlParams } from "@/hooks/use-url-params";
import { APPLICATION_STAGE_VALUES } from "@/lib/schemas";
import { ArrowUpDown, Briefcase, ClockFading } from "lucide-react";

// Candidates having at least one application in the stage
const stageOptions: FilterOption[] = [
  { value: "all", label: "Tutte le fasi" },
  ...APPLICATION_STAGE_VALUES.map((stage) => ({
    value: stage,
    label: APPLICATION_STAGE_PRESENTATION[stage].label,
  })),
];

const sortOptions: FilterOption[] = [
  { value: "newest", label: "Più recenti" },
  { value: "oldest", label: "Meno recenti" },
  { value: "name", label: "Nome" },
];

/** Search, stage, position and sort filters of the candidates list. */
export const SearchAndFilterCandidates = ({
  positionItems = [],
}: {
  positionItems?: FilterOption[];
}) => {
  const { get } = useUrlParams();
  const hasActiveFilters = Boolean(
    get("search") || get("stage") || get("position") || get("sort"),
  );

  return (
    <div className="@container">
      <div className="flex @[800px]:flex-row flex-col gap-4">
        <UrlSearchInput placeholder="Cerca candidati..." />
        <div className="flex flex-wrap gap-2">
          <UrlSelectFilter
            param="stage"
            defaultValue="all"
            icon={ClockFading}
            ariaLabel="Stato della candidatura"
            options={stageOptions}
          />
          <UrlSelectFilter
            param="position"
            defaultValue="all"
            icon={Briefcase}
            ariaLabel="Posizione"
            options={[
              { value: "all", label: "Tutte le posizioni" },
              ...positionItems,
            ]}
          />
          <UrlSelectFilter
            param="sort"
            defaultValue="newest"
            icon={ArrowUpDown}
            ariaLabel="Ordina candidati"
            options={sortOptions}
          />
          <UrlResetButton active={hasActiveFilters} />
        </div>
      </div>
    </div>
  );
};
