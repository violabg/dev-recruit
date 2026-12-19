"use client";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlParams } from "@/hooks/use-url-params";
import { useState, type ReactNode } from "react";

export type PositionTab = "candidati" | "percorso" | "dettagli";

/**
 * The tabs of the position page: the board of the candidates, the path with
 * the preparation of each phase, the position details.
 */
export function PositionTabs({
  tab,
  showCandidates = true,
  children,
}: {
  tab: PositionTab;
  showCandidates?: boolean;
  children: ReactNode;
}) {
  const { setParams } = useUrlParams();
  // The clicked tab shows at once; a new tab from the server (a link) wins
  const [value, setValue] = useState<PositionTab>(tab);
  const [lastTab, setLastTab] = useState(tab);
  if (tab !== lastTab) {
    setLastTab(tab);
    setValue(tab);
  }

  return (
    <Tabs
      value={value}
      onValueChange={(next) => {
        setValue(next as PositionTab);
        setParams({ tab: next as PositionTab }, { scroll: false });
      }}
    >
      <TabsList variant="line">
        {showCandidates && (
          <TabsTrigger value="candidati" data-demo-target="tab-candidati">
            Candidati
          </TabsTrigger>
        )}
        <TabsTrigger value="percorso" data-demo-target="tab-percorso">
          Percorso
        </TabsTrigger>
        <TabsTrigger value="dettagli" data-demo-target="tab-dettagli">
          Dettagli
        </TabsTrigger>
      </TabsList>
      {children}
    </Tabs>
  );
}
