"use client";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlParams } from "@/hooks/use-url-params";
import type { ReactNode } from "react";

const TABS = ["candidati", "percorso", "dettagli"] as const;

export type PositionTab = (typeof TABS)[number];

/**
 * The tabs of the position page: the board of the candidates, the path with
 * the preparation of each phase, the position details. The URL param `tab`
 * chooses the open one. Every panel is already on the page, so switching
 * changes the URL without asking the server for it again.
 */
export function PositionTabs({
  showCandidates = true,
  children,
}: {
  showCandidates?: boolean;
  children: ReactNode;
}) {
  const { get, setParams } = useUrlParams();
  const available = showCandidates ? TABS : TABS.slice(1);
  const value = available.find((tab) => tab === get("tab")) ?? available[0];

  return (
    <Tabs
      value={value}
      onValueChange={(next) => setParams({ tab: next }, { shallow: true })}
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
