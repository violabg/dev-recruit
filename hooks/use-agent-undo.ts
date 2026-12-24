"use client";

import { toast } from "@/components/ui/toast";
import { getUiSdkHistory } from "@/lib/ui-sdk-agent";
import { describeEntry } from "@ui-sdk/react/history";
import { withSource } from "@ui-sdk/react/observe";
import { useCallback, useEffect, useRef, useState } from "react";

type ChangeSource = Parameters<typeof withSource>[0];

type UndoSummary = { count: number; descriptions: string[] };

const NOTHING_TO_UNDO: UndoSummary = { count: 0, descriptions: [] };

/**
 * The assistant's edits still on the page and their undo, which keeps the
 * user's own later edits. `onUndone` runs right after the undo.
 */
export function useAgentUndo(onUndone: () => void) {
  const [summary, setSummary] = useState<UndoSummary>(NOTHING_TO_UNDO);
  const [isUndoing, setIsUndoing] = useState(false);
  /** An undo or a revert is moving through the history: do not follow it */
  const isSeekingRef = useRef(false);

  // Track active (unreverted) agent history entries so Annulla selectively
  // reverts AI edits via history.undoSource("agent") while preserving manual edits.
  useEffect(() => {
    const history = getUiSdkHistory();
    if (!history) return;

    const syncAgentHistory = () => {
      if (isSeekingRef.current) return;
      const pos = history.position();
      const active = history
        .entries()
        .slice(0, pos)
        .filter((entry) => entry.source === "agent" && !entry.reverted);
      const nextCount = active.length;
      const nextDescriptions = active.slice(-3).map(describeEntry);
      setSummary((prev) =>
        prev.count === nextCount &&
        prev.descriptions.length === nextDescriptions.length &&
        prev.descriptions.every((d, i) => d === nextDescriptions[i])
          ? prev
          : { count: nextCount, descriptions: nextDescriptions },
      );
    };

    syncAgentHistory();
    const unsubscribe = history.subscribe(syncAgentHistory);
    return () => {
      unsubscribe();
    };
  }, []);

  const undo = async (source: ChangeSource = "mouse") => {
    const history = getUiSdkHistory();
    if (!history || summary.count === 0) return;
    setIsUndoing(true);
    isSeekingRef.current = true;
    try {
      await withSource(source, () => history.undoSource("agent"));
      onUndone();
      const pos = history.position();
      const remaining = history
        .entries()
        .slice(0, pos)
        .filter((entry) => entry.source === "agent" && !entry.reverted);
      setSummary({
        count: remaining.length,
        descriptions: remaining.slice(-3).map(describeEntry),
      });
      toast.success(
        "Modifiche dell'assistente annullate (modifiche manuali preservate)",
      );
    } finally {
      isSeekingRef.current = false;
      setIsUndoing(false);
    }
  };

  /** Runs a revert without following each of its steps */
  const whileSeeking = async (revert: () => Promise<unknown>) => {
    isSeekingRef.current = true;
    try {
      await revert();
    } finally {
      isSeekingRef.current = false;
    }
  };

  const forget = useCallback(() => {
    setSummary(NOTHING_TO_UNDO);
    getUiSdkHistory()?.clear();
  }, []);

  return { summary, isUndoing, undo, whileSeeking, forget };
}
