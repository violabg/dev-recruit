import type { WidgetTone } from "./types";

const TONES: readonly WidgetTone[] = [
  "pending",
  "progress",
  "done",
  "cancelled",
  "expired",
  "warning",
];

/** Tone of a presentation class list, using the shared stage tokens. */
export function toneOf(classes: string): WidgetTone {
  const stage = /\bbg-stage-([a-z]+)/.exec(classes)?.[1];
  if (stage && TONES.includes(stage as WidgetTone)) return stage as WidgetTone;
  if (/\bbg-success\b|\bbg-success\//.test(classes)) return "done";
  if (/\bbg-warning\b|\bbg-warning\//.test(classes)) return "warning";
  return "muted";
}
