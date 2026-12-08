"use client";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useUrlParams } from "@/hooks/use-url-params";
import { useId } from "react";

/**
 * "Solo i miei": a view filter on the dashboard lists. Off by default; it
 * never limits what the user can open or change.
 */
export function MineToggle({ label = "Solo i miei" }: { label?: string }) {
  const { get, setParams, isPending } = useUrlParams();
  const id = useId();

  return (
    <div className="flex shrink-0 items-center gap-2">
      <Switch
        id={id}
        checked={get("mine") === "1"}
        onCheckedChange={(value: boolean) =>
          setParams({ mine: value ? "1" : null })
        }
        disabled={isPending}
      />
      <Label htmlFor={id}>{label}</Label>
    </div>
  );
}
