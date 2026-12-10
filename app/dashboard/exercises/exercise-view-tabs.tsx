"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlParams } from "@/hooks/use-url-params";

type ViewTabsProps = {
  defaultValue: "table" | "grid";
  tableContent: React.ReactNode;
  gridContent: React.ReactNode;
};

/**
 * URL-controlled tabs component for exercise view switching
 * Syncs tab state with URL search params for shareable links
 */
export function ExerciseViewTabs({
  defaultValue,
  tableContent,
  gridContent,
}: ViewTabsProps) {
  const { setParams } = useUrlParams();

  const handleViewChange = (value: string | null) => {
    if (!value) return;
    setParams({ view: value }, { keepPage: true, defaults: { view: "table" } });
  };

  return (
    <Tabs
      value={defaultValue}
      className="w-full"
      onValueChange={handleViewChange}
    >
      <div className="flex justify-between items-center">
        <TabsList>
          <TabsTrigger value="table">Tabella</TabsTrigger>
          <TabsTrigger value="grid">Griglia</TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="table" className="pt-4">
        {tableContent}
      </TabsContent>
      <TabsContent value="grid" className="@container pt-4">
        {gridContent}
      </TabsContent>
    </Tabs>
  );
}
