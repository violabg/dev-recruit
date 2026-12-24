"use client";

import {
  EMPTY_PAGE_CONTROLS,
  readPageControls,
  type PageControlsSnapshot,
} from "@/lib/assistant/follow-up-prompts";
import { getUiSdkAgent } from "@/lib/ui-sdk-agent";
import { useEffect, useState } from "react";

/** A control the user changed by hand, told to the assistant on the next turn */
export type ManualChange = {
  ref: string;
  label: string;
  key: string;
  value: unknown;
};

function samePageControls(
  a: PageControlsSnapshot,
  b: PageControlsSnapshot,
): boolean {
  if (
    a.hasFormFields !== b.hasFormFields ||
    a.activeTab !== b.activeTab ||
    a.submitLabel !== b.submitLabel ||
    a.formTitle !== b.formTitle ||
    a.buttons.length !== b.buttons.length ||
    a.tabs.length !== b.tabs.length ||
    a.links.length !== b.links.length
  ) {
    return false;
  }
  for (let i = 0; i < a.buttons.length; i++) {
    if (a.buttons[i] !== b.buttons[i]) return false;
  }
  for (let i = 0; i < a.tabs.length; i++) {
    if (a.tabs[i] !== b.tabs[i]) return false;
  }
  for (let i = 0; i < a.links.length; i++) {
    if (
      a.links[i].href !== b.links[i].href ||
      a.links[i].label !== b.links[i].label
    ) {
      return false;
    }
  }
  return true;
}

/**
 * What the assistant knows of the open page: the controls behind the quick
 * prompts, the labels to mention with @, and the user's own edits.
 * `onManualChange` must keep its identity.
 */
export function useAssistantPage({
  inDashboard,
  panelOpen,
  pathname,
  isBusy,
  staged,
  onManualChange,
}: {
  inDashboard: boolean;
  panelOpen: boolean;
  pathname: string;
  isBusy: boolean;
  /** The preview under way: a new one changes the page's controls */
  staged: unknown;
  onManualChange: (change: ManualChange) => void;
}) {
  const [pageControls, setPageControls] =
    useState<PageControlsSnapshot>(EMPTY_PAGE_CONTROLS);
  const [mentionableControls, setMentionableControls] = useState<string[]>([]);

  // Observe UI SDK changes via agent.subscribe(): refresh quick prompts when
  // page controls change and queue manual user edits for the next turn.
  useEffect(() => {
    if (!inDashboard) return;
    const agent = getUiSdkAgent();
    if (!agent) return;

    let rescanTimer: number | null = null;
    const scan = () => {
      if (!panelOpen) return;
      const rawSnapshot = agent.snapshot();
      const next = readPageControls(rawSnapshot);
      setPageControls((prev) => (samePageControls(prev, next) ? prev : next));

      const labels: string[] = [];
      const seen = new Set<string>();
      for (const entry of rawSnapshot) {
        if (
          entry.offPage ||
          entry.component === "tooltip" ||
          entry.component === "more"
        ) {
          continue;
        }
        const label = entry.label?.trim();
        if (!label || seen.has(label)) continue;
        seen.add(label);
        labels.push(label);
        if (labels.length >= 25) break;
      }
      setMentionableControls((prev) =>
        prev.length === labels.length &&
        prev.every((value, idx) => value === labels[idx])
          ? prev
          : labels,
      );
    };

    const t0 = panelOpen ? window.setTimeout(scan, 0) : null;
    const t1 = panelOpen ? window.setTimeout(scan, 250) : null;
    const t2 = panelOpen ? window.setTimeout(scan, 900) : null;

    const unsubscribe = agent.subscribe((change) => {
      if (
        change.source !== "agent" &&
        change.source !== "programmatic" &&
        change.key !== "open"
      ) {
        onManualChange({
          ref: change.ref,
          label: change.label ?? change.ref,
          key: change.key,
          value: change.value,
        });
      }
      if (panelOpen) {
        if (rescanTimer !== null) window.clearTimeout(rescanTimer);
        rescanTimer = window.setTimeout(scan, 200);
      }
    });

    return () => {
      unsubscribe();
      if (t0 !== null) window.clearTimeout(t0);
      if (t1 !== null) window.clearTimeout(t1);
      if (t2 !== null) window.clearTimeout(t2);
      if (rescanTimer !== null) window.clearTimeout(rescanTimer);
    };
  }, [inDashboard, panelOpen, pathname, isBusy, staged, onManualChange]);

  return { pageControls, mentionableControls };
}
