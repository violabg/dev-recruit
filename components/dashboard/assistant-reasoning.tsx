"use client";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Brain, ChevronDown, Loader2 } from "lucide-react";
import { useState } from "react";

/**
 * The model's reasoning for one step of an assistant reply. Open while the
 * model is thinking, collapsed once it is done, unless the viewer toggled it.
 */
export function AssistantReasoning({
  text,
  streaming,
}: {
  text: string;
  streaming: boolean;
}) {
  const [userOpen, setUserOpen] = useState<boolean | null>(null);
  const open = userOpen ?? streaming;

  return (
    <Collapsible open={open} onOpenChange={setUserOpen}>
      <CollapsibleTrigger
        render={
          <button
            type="button"
            aria-expanded={open}
            className="flex w-fit items-center gap-1.5 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
          />
        }
      >
        {streaming ? (
          <Loader2 className="size-3 animate-spin" />
        ) : (
          <Brain className="size-3" />
        )}
        <span>{streaming ? "Sto ragionando..." : "Ragionamento"}</span>
        <ChevronDown
          className={`size-3 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <p className="mt-1 max-h-48 overflow-y-auto whitespace-pre-wrap border-l-2 pl-2 text-[11px] leading-relaxed text-muted-foreground">
          {text}
        </p>
      </CollapsibleContent>
    </Collapsible>
  );
}
