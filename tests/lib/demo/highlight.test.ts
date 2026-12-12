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

  it("ignores sidebar chrome aria-labels and hidden agent controls when matching short labels like Apri", () => {
    document.body.innerHTML = `
      <div data-slot="sidebar">
        <div data-agent-hidden="">
          <button aria-label="Apri guida demo HR in una nuova finestra">Guida Demo HR</button>
        </div>
        <a href="/dashboard/candidates">Candidati</a>
      </div>
      <div data-slot="sidebar-inset">
        <header>
          <button aria-label="Apri o chiudi la barra laterale"></button>
        </header>
        <main>
          <button role="tab">Candidati</button>
          <a href="/dashboard/sessions/s-1">
            <span>Sofia Riva</span>
            <span>Apri</span>
          </a>
        </main>
      </div>
    `;

    expect(highlightDemoTarget("Apri")).toBe(true);
    expect(highlighted()).toEqual(["Apri"]);

    expect(highlightDemoTarget("Candidati")).toBe(true);
    const active = document.querySelector("[data-demo-highlighted]");
    expect(active?.getAttribute("role")).toBe("tab");

    expect(highlightDemoTarget("Sofia Riva")).toBe(true);
    expect(document.querySelector("[data-demo-highlighted]")?.tagName).toBe("A");
  });

  it("returns false for Apri when only icon-only chrome buttons start with Apri in aria-label", () => {
    document.body.innerHTML = `
      <div data-slot="sidebar-inset">
        <header>
          <button aria-label="Apri o chiudi la barra laterale"></button>
          <a href="/guida" aria-label="Apri la guida operativa"></a>
        </header>
      </div>
    `;
    expect(highlightDemoTarget("Apri")).toBe(false);
    expect(highlighted()).toEqual([]);
  });

  it("prefers submit buttons over card titles, matches trailing periods, and matches summary prefixes", () => {
    document.body.innerHTML = `
      <main>
        <details>
          <summary>Riscontri inviati (2) · 12 dic</summary>
        </details>
        <div data-slot="card-title">Registra la decisione</div>
        <button type="submit">Registra la decisione</button>
        <span>In attesa dei riscontri di Luca Ferri.</span>
      </main>
    `;

    expect(highlightDemoTarget("Registra la decisione")).toBe(true);
    expect(document.querySelector("[data-demo-highlighted]")?.tagName).toBe(
      "BUTTON",
    );

    expect(highlightDemoTarget("In attesa dei riscontri di Luca Ferri")).toBe(
      true,
    );
    expect(highlighted()).toEqual(["In attesa dei riscontri di Luca Ferri."]);

    expect(highlightDemoTarget("Riscontri inviati")).toBe(true);
    expect(document.querySelector("[data-demo-highlighted]")?.tagName).toBe(
      "SUMMARY",
    );
  });
});
