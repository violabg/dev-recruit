import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearDemoHighlight, highlightDemoTarget } from "@/lib/demo/highlight";

vi.mock("@/lib/ui-sdk-agent", () => ({ getUiSdkAgent: () => null }));

describe("highlightDemoTarget", () => {
  beforeEach(() => {
    // jsdom has no layout: every element counts as rendered
    vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([
      {},
    ] as unknown as DOMRectList);
    HTMLElement.prototype.scrollIntoView = vi.fn();
    document.body.innerHTML = `
      <button>Invia candidatura</button>
      <button>Invia</button>
      <a href="/a/1">Sofia Riva Tocca a te · Triage</a>
      <div><p>Tocca a Luca Ferri · Riscontro · Prova tecnica</p></div>
      <div aria-hidden="true"><button>Nascosto</button></div>
    `;
  });

  afterEach(() => {
    clearDemoHighlight();
    vi.restoreAllMocks();
  });

  const highlighted = () =>
    Array.from(document.querySelectorAll("[data-demo-highlighted]")).map(
      (el) => el.textContent,
    );

  it("prefers the control whose text is exactly the label", () => {
    expect(highlightDemoTarget("Invia")).toBe(true);
    expect(highlighted()).toEqual(["Invia"]);
  });

  it("finds a card link by the name it starts with", () => {
    expect(highlightDemoTarget("Sofia Riva")).toBe(true);
    expect(highlighted()).toEqual(["Sofia Riva Tocca a te · Triage"]);
  });

  it("finds a status line by its text, innermost element only", () => {
    expect(
      highlightDemoTarget("Tocca a Luca Ferri · Riscontro · Prova tecnica"),
    ).toBe(true);
    expect(document.querySelector("p")).toHaveAttribute("data-demo-highlighted");
    expect(document.querySelector("div")).not.toHaveAttribute(
      "data-demo-highlighted",
    );
  });

  it("reports labels that are absent or hidden, and keeps one highlight at a time", () => {
    highlightDemoTarget("Invia");
    expect(highlightDemoTarget("Pianifica sessione")).toBe(false);
    expect(highlightDemoTarget("Nascosto")).toBe(false);
    expect(highlighted()).toEqual([]);
  });

  it("clears the highlight", () => {
    highlightDemoTarget("Invia");
    clearDemoHighlight();
    expect(highlighted()).toEqual([]);
  });
});
