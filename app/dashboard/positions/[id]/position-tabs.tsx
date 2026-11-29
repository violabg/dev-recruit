"use client";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

export type PositionTab = "candidati" | "percorso" | "dettagli";

/**
 * The tabs of the position page: the board of the candidates, the path with
 * the preparation of each phase, the position details.
 */
export function PositionTabs({
  tab,
  children,
}: {
  tab: PositionTab;
  children: ReactNode;
}) {
  const router = useRouter();
  const [value, setValue] = useState<PositionTab>(tab);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setValue(tab);
  }, [tab]);

  return (
    <Tabs
      value={value}
      onValueChange={(next) => {
        setValue(next as PositionTab);
        router.replace(`?tab=${next}` as never, { scroll: false });
      }}
    >
      <TabsList variant="line">
        <TabsTrigger value="candidati">Candidati</TabsTrigger>
        <TabsTrigger value="percorso">Percorso</TabsTrigger>
        <TabsTrigger value="dettagli">Dettagli</TabsTrigger>
      </TabsList>
      {children}
    </Tabs>
  );
}
