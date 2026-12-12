"use client";

import { elementOf } from "@ui-sdk/core/observe";
import { getUiSdkAgent } from "@/lib/ui-sdk-agent";

const ATTRIBUTE = "data-demo-highlighted";

/** Interactive controls prioritized over headings and static text. */
const INTERACTIVE_SELECTOR = [
  "button",
  "a[href]",
  "[role=button]",
  "[role=tab]",
  "summary",
].join(",");

/** Headings and form labels, matched after interactive controls. */
const HEADING_SELECTOR = [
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
  return (text ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.]+$/, "")
    .toLocaleLowerCase("it");
}

function isVisible(el: Element): el is HTMLElement {
  return (
    el instanceof HTMLElement &&
    el.getClientRects().length > 0 &&
    getComputedStyle(el).visibility !== "hidden" &&
    !el.closest("[inert],[aria-hidden=true],[data-agent-hidden]")
  );
}

function visibleTextOf(el: HTMLElement): string {
  return normalize(el.innerText ?? el.textContent);
}

function ariaLabelOf(el: HTMLElement): string {
  return normalize(el.getAttribute("aria-label"));
}

function exactMatches(el: HTMLElement, label: string): boolean {
  return visibleTextOf(el) === label || ariaLabelOf(el) === label;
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

function findInList(
  interactive: HTMLElement[],
  headings: HTMLElement[],
  texts: HTMLElement[],
  label: string,
): HTMLElement | null {
  const exactInteractive = interactive.find((el) => exactMatches(el, label));
  if (exactInteractive) return exactInteractive;

  const exactHeading = headings.find((el) => exactMatches(el, label));
  if (exactHeading) return exactHeading;

  // A card or row link starts with the visible name it shows (for example a candidate).
  // Never prefix-match aria-label, so short verbs like "Apri" cannot hijack chrome buttons.
  const prefix = interactive.find(
    (el) =>
      el.matches("a[href],button,[role=button],summary") &&
      visibleTextOf(el).startsWith(label),
  );
  if (prefix) return prefix;

  const matchingTexts = texts.filter((el) => exactMatches(el, label));
  return (
    matchingTexts.find(
      (el) => !matchingTexts.some((other) => other !== el && el.contains(other)),
    ) ?? null
  );
}

/**
 * Finds the best visible match for `label`, searching page/dialog content
 * before falling back to the sidebar so page tabs and rows beat nav links.
 */
function findByText(label: string): HTMLElement | null {
  const inSidebar = (el: HTMLElement) => Boolean(el.closest("[data-slot=sidebar]"));

  const allInteractive = Array.from(
    document.querySelectorAll(INTERACTIVE_SELECTOR),
  ).filter(isVisible);
  const allHeadings = Array.from(
    document.querySelectorAll(HEADING_SELECTOR),
  ).filter(isVisible);
  const allTexts = Array.from(document.querySelectorAll(TEXT_SELECTOR)).filter(
    isVisible,
  );

  const pageMatch = findInList(
    allInteractive.filter((el) => !inSidebar(el)),
    allHeadings.filter((el) => !inSidebar(el)),
    allTexts.filter((el) => !inSidebar(el)),
    label,
  );
  if (pageMatch) return pageMatch;

  return findInList(
    allInteractive.filter(inSidebar),
    allHeadings.filter(inSidebar),
    allTexts.filter(inSidebar),
    label,
  );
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
