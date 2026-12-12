"use client";

import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@/components/ui/segmented-control";
import { useUrlParams } from "@/hooks/use-url-params";
import { useState } from "react";

type ViewTabsProps = {
  defaultValue: "table" | "grid";
  tableContent: React.ReactNode;
  gridContent: React.ReactNode;
};

export function ExerciseViewTabs({
  defaultValue,
  tableContent,
  gridContent,
}: ViewTabsProps) {
  const { setParams } = useUrlParams();
  const [value, setValue] = useState<"table" | "grid">(defaultValue);
  const [lastDefaultValue, setLastDefaultValue] = useState(defaultValue);
  if (defaultValue !== lastDefaultValue) {
    setLastDefaultValue(defaultValue);
    setValue(defaultValue);
  }

  const handleViewChange = (next: string | null) => {
    if (!next) return;
    setValue(next as "table" | "grid");
    setParams({ view: next }, { keepPage: true, defaults: { view: "table" } });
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
