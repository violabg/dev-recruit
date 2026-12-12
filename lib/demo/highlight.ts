"use client";

import { elementOf } from "@ui-sdk/core/observe";
import { getUiSdkAgent } from "@/lib/ui-sdk-agent";

const ATTRIBUTE = "data-demo-highlighted";

/** Interactive or titled elements, the usual target of a guide label. */
const CONTROL_SELECTOR = [
  "button",
  "a[href]",
  "[role=button]",
  "[role=tab]",
  "summary",
  "label",
  "legend",
  "h1",
  "h2",
  "h3",
  "h4",
  "[data-slot=card-title]",
].join(",");

/** Any element that can hold a short visible text, for status lines. */
const TEXT_SELECTOR = "p,span,div,li,dd,dt,strong,td,th";

function normalize(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim().toLocaleLowerCase("it");
}

function isVisible(el: Element): el is HTMLElement {
  return (
    el instanceof HTMLElement &&
    el.getClientRects().length > 0 &&
    getComputedStyle(el).visibility !== "hidden" &&
    !el.closest("[inert],[aria-hidden=true]")
  );
}

function textOf(el: HTMLElement): string {
  return normalize(el.getAttribute("aria-label") || el.innerText);
}

/** UI SDK components (fields, selects, dialogs) found by their label. */
function findAgentComponent(label: string): HTMLElement | null {
  const agent = getUiSdkAgent();
  if (!agent) return null;
  try {
    const match = agent
      .snapshot()
      .find((component) => normalize(component.label) === label);
    const el = match ? elementOf(match.ref) : null;
    return el && isVisible(el) ? el : null;
  } catch {
    return null;
  }
}

/** The innermost visible elements whose own text is `label`. */
function findByText(label: string): HTMLElement | null {
  const controls = Array.from(document.querySelectorAll(CONTROL_SELECTOR)).filter(
    isVisible,
  );
  const exact = controls.find((el) => textOf(el) === label);
  if (exact) return exact;
  // A card or row link starts with the name it shows (for example a candidate)
  const prefix = controls.find(
    (el) => el.matches("a[href],button,[role=button]") && textOf(el).startsWith(label),
  );
  if (prefix) return prefix;

  const texts = Array.from(document.querySelectorAll(TEXT_SELECTOR)).filter(
    (el): el is HTMLElement => isVisible(el) && textOf(el) === label,
  );
  return texts.find((el) => !texts.some((other) => other !== el && el.contains(other))) ?? null;
}

let clearCurrent: (() => void) | null = null;

/** Removes the highlight placed by `highlightDemoTarget`, if any. */
export function clearDemoHighlight(): void {
  clearCurrent?.();
  clearCurrent = null;
}

/**
 * Outlines on the page the control or text a guide card names, and scrolls it
 * into view. Returns whether it was found.
 */
export function highlightDemoTarget(label: string): boolean {
  clearDemoHighlight();
  const wanted = normalize(label);
  if (!wanted) return false;

  const el = findAgentComponent(wanted) ?? findByText(wanted);
  if (!el) return false;

  el.setAttribute(ATTRIBUTE, "");
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  clearCurrent = () => el.removeAttribute(ATTRIBUTE);
  return true;
}
