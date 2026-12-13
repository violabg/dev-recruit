"use client";

import { elementOf } from "@ui-sdk/core/observe";
import { getUiSdkAgent } from "@/lib/ui-sdk-agent";
import { DEMO_TARGETS } from "./targets";

const ATTRIBUTE = "data-demo-highlighted";
const SIDEBAR = "[data-slot=sidebar]";
const CONTROLS =
  "button,a[href],[role=button],[role=tab],[role=option],[role=radiogroup],[role=radiogroup] label,summary";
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
      .find((el) => !el.closest("[data-agent-hidden]") && exactMatches(el, label)) ?? null
  );
}

let current: HTMLElement | null = null;

export function clearDemoHighlight(): void {
  current?.removeAttribute(ATTRIBUTE);
  current = null;
}

/** An explicit target is resolved locally, never as a selector from another tab. */
export function highlightDemoTarget(token: string): boolean {
  clearDemoHighlight();
  const [label, key] = token.split("|");
  const wanted = normalize(label);
  if (!wanted) return false;

  if (key) {
    if (!Object.hasOwn(DEMO_TARGETS, key)) return false;
    const selector = DEMO_TARGETS[key as keyof typeof DEMO_TARGETS];
    current =
      Array.from(document.querySelectorAll(selector))
        .filter(isVisible)
        .find((el) => {
          if (key === "assistant" || key === "positions") return true;
          if (key === "advance" || key === "candidatesTab") {
            return exactMatches(el, wanted);
          }
          return visibleTextOf(el).includes(wanted);
        }) ?? null;
  } else {
    current = findByText(wanted);
  }
  if (!current) return false;

  current.setAttribute(ATTRIBUTE, "");
  current.scrollIntoView({
    block: "center",
    inline: "nearest",
    behavior: "instant",
  });
  return true;
}
