"use client";

import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@/components/ui/segmented-control";
import { useUrlParams } from "@/hooks/use-url-params";

type ViewTabsProps = {
  tableContent: React.ReactNode;
  gridContent: React.ReactNode;
};

/** Table or grid, from the URL param `view`; both are already on the page. */
export function ExerciseViewTabs({
  tableContent,
  gridContent,
}: ViewTabsProps) {
  const { get, setParams } = useUrlParams();
  const value = get("view") === "grid" ? "grid" : "table";

  const handleViewChange = (next: string | null) => {
    if (!next) return;
    setParams(
      { view: next },
      { keepPage: true, shallow: true, defaults: { view: "table" } },
    );
  };

  return (
    <div className="w-full">
      <div className="flex justify-between items-center">
        <SegmentedControl
          aria-label="Vista esercizi"
          value={value}
          onValueChange={handleViewChange}
        >
          <SegmentedControlIndicator />
          <SegmentedControlItem value="table">Tabella</SegmentedControlItem>
          <SegmentedControlItem value="grid">Griglia</SegmentedControlItem>
        </SegmentedControl>
      </div>
      {value === "table" ? (
        <div className="pt-4">{tableContent}</div>
      ) : (
        <div className="@container pt-4">{gridContent}</div>
      )}
    </div>
  );
}
