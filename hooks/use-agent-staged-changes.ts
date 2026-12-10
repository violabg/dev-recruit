"use client";

import { getUiSdkAgent, highlightAgentRefs } from "@/lib/ui-sdk-agent";
import { stageChanges, type StagedChange } from "@ui-sdk/react/history";
import { useCallback, useEffect, useRef, useState } from "react";

export type AppliedStagedChange = {
  ref: string;
  key: string;
  before: unknown;
  value: unknown;
};

export type ActiveStagedSession = {
  id: number;
  summary: string;
  applied: readonly AppliedStagedChange[];
};

type InternalStagedEntry = ActiveStagedSession & {
  revert: () => Promise<AppliedStagedChange[]>;
};

/**
 * Manages a stack of reversible UI SDK staged suggestions (`stageChanges`)
 * with live visual highlights (`elementOf`) on the affected controls.
 *
 * Supports reverting one request at a time (`revertLast`) or reverting all
 * staged requests in reverse order (`revertAll`).
 */
export function useAgentStagedChanges() {
  const [sessions, setSessions] = useState<ActiveStagedSession[]>([]);
  const stackRef = useRef<InternalStagedEntry[]>([]);
  const nextIdRef = useRef(1);
  const clearHighlightRef = useRef<(() => void) | null>(null);

  const syncHighlights = useCallback((stack: readonly InternalStagedEntry[]) => {
    clearHighlightRef.current?.();
    clearHighlightRef.current = null;
    const refs = Array.from(
      new Set(stack.flatMap((entry) => entry.applied.map((item) => item.ref))),
    );
    if (refs.length > 0) {
      clearHighlightRef.current = highlightAgentRefs(refs, 0);
    }
  }, []);

  useEffect(() => {
    return () => {
      clearHighlightRef.current?.();
      clearHighlightRef.current = null;
    };
  }, []);

  const stage = useCallback(
    async (
      summary: string,
      changes: readonly StagedChange[],
    ): Promise<readonly AppliedStagedChange[]> => {
      const agent = getUiSdkAgent();
      if (!agent || changes.length === 0) return [];

      const result = await stageChanges(agent, changes);

      if (result.applied.length > 0) {
        const entry: InternalStagedEntry = {
          id: nextIdRef.current++,
          summary,
          applied: result.applied,
          revert: result.revert,
        };
        const nextStack = [...stackRef.current, entry];
        stackRef.current = nextStack;
        syncHighlights(nextStack);
        setSessions(
          nextStack.map(({ id, summary: s, applied }) => ({
            id,
            summary: s,
            applied,
          })),
        );
      }

      return result.applied;
    },
    [syncHighlights],
  );

  const accept = useCallback(() => {
    stackRef.current = [];
    syncHighlights([]);
    setSessions([]);
  }, [syncHighlights]);

  const revertLast = useCallback(async () => {
    const last = stackRef.current[stackRef.current.length - 1];
    if (!last) return [];
    const nextStack = stackRef.current.slice(0, -1);
    stackRef.current = nextStack;
    syncHighlights(nextStack);
    setSessions(
      nextStack.map(({ id, summary, applied }) => ({ id, summary, applied })),
    );
    return last.revert();
  }, [syncHighlights]);

  const revertAll = useCallback(async () => {
    const toRevert = [...stackRef.current].reverse();
    stackRef.current = [];
    syncHighlights([]);
    setSessions([]);
    const failed: AppliedStagedChange[] = [];
    for (const entry of toRevert) {
      const leftovers = await entry.revert();
      failed.push(...leftovers);
    }
    return failed;
  }, [syncHighlights]);

  const latest = sessions.length > 0 ? sessions[sessions.length - 1] : null;

  return {
    sessions,
    staged: latest,
    stage,
    accept,
    revert: revertLast,
    revertLast,
    revertAll,
  };
}
