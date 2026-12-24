"use client";

import { bindPersistentLayer } from "@ui-sdk/core";
import { elementOf } from "@ui-sdk/core/observe";
import { getUiSdkAgent } from "@/lib/ui-sdk-agent";
import { DEMO_TARGETS } from "./targets";

const OVERLAY_ID = "devrecruit-demo-highlight-overlay";
const SIDEBAR = "[data-slot=sidebar]";
const CONTROLS =
  "button,a[href],[role=button],[role=tab],[role=option],[role=radiogroup],[role=radiogroup] label,summary,[role=combobox]";
const HEADINGS = "label,legend,h1,h2,h3,h4,[data-slot=card-title]";
const TEXT = "p,span,div,li,dd,dt,strong,td,th";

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
    !el.closest("[hidden],[inert],[aria-hidden=true]")
  );
}

function visibleTextOf(el: HTMLElement): string {
  return normalize(el.innerText ?? el.textContent);
}

function exactMatches(el: HTMLElement, label: string): boolean {
  return (
    visibleTextOf(el) === label ||
    normalize(el.getAttribute("aria-label")) === label
  );
}

function pageElement(el: Element): el is HTMLElement {
  return isVisible(el) && !el.closest(`${SIDEBAR},[data-agent-hidden]`);
}

/** The SDK knows the labels of composite fields such as date and time. */
function findAgentComponent(label: string): HTMLElement | null {
  const agent = getUiSdkAgent();
  if (!agent) return null;
  try {
    for (const component of agent.snapshot()) {
      if (normalize(component.label) !== label) continue;
      const el = elementOf(component.ref);
      if (el && pageElement(el)) return el;
    }
  } catch {
    return null;
  }
  return null;
}

function findByText(label: string): HTMLElement | null {
  const controls = Array.from(document.querySelectorAll(CONTROLS)).filter(
    pageElement,
  );
  const control = controls.find((el) => exactMatches(el, label));
  if (control) return control;

  const field = findAgentComponent(label);
  if (field) return field;

  // Allow card names and labels with counts, never "Pianifica" for
  // "Pianifica sessione" or "Invia" for "Invia candidatura".
  const named = controls.find((el) => {
    const text = visibleTextOf(el);
    return (
      text.startsWith(label + " (") ||
      (label.includes(" ") &&
        el.matches("a[href],summary,[aria-expanded]") &&
        text.startsWith(label + " "))
    );
  });
  if (named) return named;

  const heading = Array.from(document.querySelectorAll(HEADINGS))
    .filter(pageElement)
    .find((el) => exactMatches(el, label));
  if (heading) return heading;

  const texts = Array.from(document.querySelectorAll(TEXT))
    .filter(pageElement)
    .filter((el) => exactMatches(el, label));
  const inner = texts.find(
    (el) => !texts.some((other) => other !== el && el.contains(other)),
  );
  if (inner) return inner;

  return (
    Array.from(document.querySelectorAll(`${SIDEBAR} a[href]`))
      .filter(isVisible)
      .find(
        (el) => !el.closest("[data-agent-hidden]") && exactMatches(el, label),
      ) ?? null
  );
}

/** Explicit selector keys that match directly without requiring label text inside. */
const DIRECT_SELECTOR_KEYS = new Set<string>([
  "assistant",
  "assistantRevert",
  "positions",
  "positionExtras",
  "addPhaseForm",
  "addPhaseSubmit",
  "prepareFirstPhase",
  "phaseAiGenerate",
  "phaseInterviewers",
  "phaseSavePreparation",
  "phaseCopyExercise",
  "phaseCreateExercise",
  "phaseNextStep",
  "publishPosition",
  "exercisesCreateForPhase",
  "openBackend",
  "openIntegration",
  "lastAnswerPoints",
  "exerciseDetail",
]);

function resolveElement(token: string): HTMLElement | null {
  const [label, key] = token.split("|");
  const wanted = normalize(label);
  if (!wanted) return null;

  if (key) {
    if (!Object.hasOwn(DEMO_TARGETS, key)) return null;
    const selector = DEMO_TARGETS[key as keyof typeof DEMO_TARGETS];
    return (
      Array.from(document.querySelectorAll(selector))
        .filter(isVisible)
        .find((el) => {
          if (DIRECT_SELECTOR_KEYS.has(key)) return true;
          if (key === "advance" || key === "candidatesTab" || key === "pathTab") {
            return exactMatches(el, wanted);
          }
          return visibleTextOf(el).includes(wanted);
        }) ?? null
    );
  }
  return findByText(wanted);
}

let current: HTMLElement | null = null;
let currentAgentRef: string | null = null;
let overlayEl: HTMLDivElement | null = null;
let cleanupTracking: (() => void) | null = null;

function resolveAgentRefForElement(el: HTMLElement): string | null {
  const agent = getUiSdkAgent();
  if (!agent) return null;
  try {
    for (const entry of agent.snapshot()) {
      if (entry.offPage || entry.component === "more") continue;
      const node = elementOf(entry.ref);
      if (node && (node === el || el.contains(node) || node.contains(el))) {
        return entry.ref;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function removeOverlay(): void {
  cleanupTracking?.();
  cleanupTracking = null;
  if (overlayEl) {
    if (typeof overlayEl.hidePopover === "function") {
      try {
        overlayEl.hidePopover();
      } catch {
        // Ignore if not currently open as a popover.
      }
    }
    overlayEl.remove();
  }
  overlayEl = null;
}

function mountOverlay(
  target: HTMLElement,
  stepIndex?: number,
  caption?: string,
): void {
  removeOverlay();
  if (typeof document === "undefined" || !document.body) return;

  const box = document.createElement("div");
  box.id = OVERLAY_ID;
  box.setAttribute("popover", "manual");
  box.setAttribute("data-agent-hidden", "");
  box.setAttribute("aria-hidden", "true");
  box.setAttribute("data-demo-overlay", "");

  if (typeof stepIndex === "number" && stepIndex > 0) {
    const badge = document.createElement("span");
    badge.setAttribute("data-demo-overlay-badge", "");
    badge.textContent = String(stepIndex);
    box.appendChild(badge);
  }

  if (caption) {
    const tip = document.createElement("span");
    tip.setAttribute("data-demo-overlay-callout", "");
    tip.textContent = caption;
    box.appendChild(tip);
  }

  document.body.appendChild(box);
  overlayEl = box;

  // Put the overlay in the browser top layer so it stays visible above
  // open UI SDK Dialogs, AlertDialogs, Selects and Comboboxes.
  if (typeof box.showPopover === "function") {
    try {
      box.showPopover();
    } catch {
      // Ignore in environments without Popover API support.
    }
  }
  const releaseLayer = bindPersistentLayer(box);

  const positionOverlay = () => {
    if (!overlayEl || !target.isConnected) {
      removeOverlay();
      return;
    }
    const rect = target.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      overlayEl.style.opacity = "0";
      return;
    }
    if (
      rect.bottom <= 0 ||
      rect.top >= window.innerHeight ||
      rect.right <= 0 ||
      rect.left >= window.innerWidth
    ) {
      overlayEl.style.opacity = "0";
      return;
    }
    const pad = 4;
    const rawTop = rect.top - pad;
    const top = Math.max(2, rawTop);
    overlayEl.style.opacity = "1";
    overlayEl.style.left = `${Math.max(2, rect.left - pad)}px`;
    overlayEl.style.top = `${top}px`;
    overlayEl.style.width = `${rect.width + pad * 2}px`;
    overlayEl.style.height = `${rect.height + pad * 2}px`;
    if (rawTop < 44) {
      overlayEl.setAttribute("data-callout-side", "bottom");
    } else {
      overlayEl.setAttribute("data-callout-side", "top");
    }
  };

  positionOverlay();

  let rafId = 0;
  const schedulePosition = () => {
    if (rafId) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = 0;
      positionOverlay();
    });
  };

  window.addEventListener("scroll", schedulePosition, true);
  window.addEventListener("resize", schedulePosition);
  const resizeObserver =
    typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(schedulePosition)
      : null;
  resizeObserver?.observe(target);
  resizeObserver?.observe(document.body);
  if (target.parentElement) {
    resizeObserver?.observe(target.parentElement);
  }

  const layoutObserver =
    typeof MutationObserver !== "undefined"
      ? new MutationObserver((mutations) => {
          const hasExternal = mutations.some(
            (m) =>
              !overlayEl ||
              (m.target !== overlayEl && !overlayEl.contains(m.target)),
          );
          if (hasExternal) schedulePosition();
        })
      : null;
  layoutObserver?.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class", "style", "hidden", "open", "data-state", "data-open"],
  });

  cleanupTracking = () => {
    releaseLayer();
    if (rafId) window.cancelAnimationFrame(rafId);
    window.removeEventListener("scroll", schedulePosition, true);
    window.removeEventListener("resize", schedulePosition);
    resizeObserver?.disconnect();
    layoutObserver?.disconnect();
  };
}

export function clearDemoHighlight(): void {
  current = null;
  currentAgentRef = null;
  removeOverlay();
}

export function getHighlightedElement(): HTMLElement | null {
  return current;
}

export function getHighlightedAgentRef(): string | null {
  return currentAgentRef;
}

export type HighlightOptions = {
  stepIndex?: number;
  caption?: string;
  scroll?: boolean;
};

/**
 * Resolves and highlights a demo target locally (never using an arbitrary
 * selector from another tab). Uses a top-layer `popover="manual"` overlay on
 * document.body without mutating attributes on React-owned nodes.
 */
export function highlightDemoTarget(
  token: string,
  options: HighlightOptions = {},
): boolean {
  clearDemoHighlight();
  const matched = resolveElement(token);
  if (!matched) return false;

  current = matched;
  currentAgentRef = resolveAgentRefForElement(matched);

  if (options.scroll !== false && typeof current.scrollIntoView === "function") {
    current.scrollIntoView({
      block: "center",
      inline: "nearest",
      behavior: "instant",
    });
  }

  mountOverlay(current, options.stepIndex, options.caption);
  return true;
}

/**
 * Async variant that falls back to `agent.query({ text })` when the page has
 * more than 100 UI SDK controls and `snapshot()` truncated the target.
 */
export async function highlightDemoTargetAsync(
  token: string,
  options: HighlightOptions = {},
): Promise<boolean> {
  if (highlightDemoTarget(token, options)) return true;
  const [rawLabel, key] = token.split("|");
  if (key) return false;
  const wanted = normalize(rawLabel);
  const agent = getUiSdkAgent();
  if (!wanted || !agent) return false;
  try {
    const found = await agent.query({ text: rawLabel.trim() });
    if (!Array.isArray(found)) return false;
    const match = found.find((entry) => normalize(entry.label) === wanted);
    if (!match) return false;
    const el = elementOf(match.ref);
    if (!el || !pageElement(el)) return false;

    clearDemoHighlight();
    current = el;
    currentAgentRef = match.ref;
    if (options.scroll !== false && typeof current.scrollIntoView === "function") {
      current.scrollIntoView({
        block: "center",
        inline: "nearest",
        behavior: "instant",
      });
    }
    mountOverlay(current, options.stepIndex, options.caption);
    return true;
  } catch {
    return false;
  }
}
