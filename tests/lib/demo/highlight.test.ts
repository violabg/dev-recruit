import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { target } from "@/lib/demo/targets";
import {
  clearDemoHighlight,
  getHighlightedElement,
  highlightDemoTarget,
} from "@/lib/demo/highlight";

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

  const highlighted = () => {
    const el = getHighlightedElement();
    return el ? [el.textContent] : [];
  };

  it("prefers the control whose text is exactly the label and mounts an overlay without mutating target attributes", () => {
    expect(highlightDemoTarget("Invia", { stepIndex: 2 })).toBe(true);
    expect(highlighted()).toEqual(["Invia"]);
    const el = getHighlightedElement()!;
    expect(el.attributes).toHaveLength(0);
    const overlay = document.querySelector("[data-demo-overlay]");
    expect(overlay).not.toBeNull();
    expect(overlay?.querySelector("[data-demo-overlay-badge]")?.textContent).toBe("2");
  });

  it("finds a card link by the name it starts with", () => {
    expect(highlightDemoTarget("Sofia Riva")).toBe(true);
    expect(highlighted()).toEqual(["Sofia Riva Tocca a te · Triage"]);
  });

  it("finds a status line by its text, innermost element only", () => {
    expect(
      highlightDemoTarget("Tocca a Luca Ferri · Riscontro · Prova tecnica"),
    ).toBe(true);
    expect(getHighlightedElement()).toBe(document.querySelector("p"));
  });

  it("reports labels that are absent or hidden, and keeps one highlight at a time", () => {
    highlightDemoTarget("Invia");
    expect(highlightDemoTarget("Pianifica sessione")).toBe(false);
    expect(highlightDemoTarget("Nascosto")).toBe(false);
    expect(highlighted()).toEqual([]);
    expect(document.querySelector("[data-demo-overlay]")).toBeNull();
  });

  it("clears the highlight and removes the overlay", () => {
    highlightDemoTarget("Invia");
    clearDemoHighlight();
    expect(highlighted()).toEqual([]);
    expect(document.querySelector("[data-demo-overlay]")).toBeNull();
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
    expect(getHighlightedElement()?.getAttribute("role")).toBe("tab");

    expect(highlightDemoTarget("Sofia Riva")).toBe(true);
    expect(getHighlightedElement()?.tagName).toBe("A");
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
    expect(getHighlightedElement()?.tagName).toBe("BUTTON");

    expect(highlightDemoTarget("In attesa dei riscontri di Luca Ferri")).toBe(
      true,
    );
    expect(highlighted()).toEqual(["In attesa dei riscontri di Luca Ferri."]);

    expect(highlightDemoTarget("Riscontri inviati")).toBe(true);
    expect(getHighlightedElement()?.tagName).toBe("SUMMARY");
  });

  it("distinguishes a summary link, its queue heading and the specific application row", () => {
    document.body.innerHTML = `
      <a href="#coda-triage">5 CV da valutare</a>
      <section id="coda-triage">
        <h2 id="coda-triage-title">CV da valutare 5</h2>
        <a href="/other">Sofia Riva · Altra posizione</a>
        <a href="/dashboard/applications/hr-demo-app-sofia">Sofia Riva · Backend</a>
      </section>
    `;
    highlightDemoTarget(target("CV da valutare", "triageCount").slice(1, -1));
    expect(highlighted()).toEqual(["5 CV da valutare"]);
    highlightDemoTarget(target("CV da valutare", "triage").slice(1, -1));
    expect(highlighted()).toEqual(["CV da valutare 5"]);
    highlightDemoTarget(target("Sofia Riva", "triageSofia").slice(1, -1));
    expect(highlighted()).toEqual(["Sofia Riva · Backend"]);
    expect(highlightDemoTarget("Sofia Riva|waitingSofia")).toBe(false);
  });

  it("only highlights an apply button inside the requested open vacancy", () => {
    const label = "Candidati per questa posizione";
    document.body.innerHTML = `
      <button>${label}</button>
      <button data-apply-position="hr-demo-backend">${label}</button>
      <div hidden><button data-apply-position="hr-demo-integration">${label}</button></div>
    `;
    expect(highlightDemoTarget(label + "|applyBackend")).toBe(true);
    expect(getHighlightedElement()).toHaveAttribute(
      "data-apply-position",
      "hr-demo-backend",
    );
    expect(highlightDemoTarget(label + "|applyIntegration")).toBe(false);
    expect(highlighted()).toEqual([]);
  });

  it("matches the session in the intended queue even when names repeat", () => {
    document.body.innerHTML = `
      <div id="coda-sessioni">
        <a href="/wrong">Sofia Riva</a>
        <a data-application-id="hr-demo-app-sofia" href="/session">Sofia Riva</a>
      </div>
      <div id="coda-riscontri">
        <a data-application-id="hr-demo-app-sofia" href="/feedback">Sofia Riva</a>
      </div>
    `;
    for (const [key, href] of [
      ["upcomingSofia", "/session"],
      ["feedbackSofia", "/feedback"],
    ]) {
      expect(highlightDemoTarget("Sofia Riva|" + key)).toBe(true);
      expect(getHighlightedElement()).toHaveAttribute("href", href);
    }
  });

  it("never substitutes a longer action or a historical status for an unavailable action", () => {
    document.body.innerHTML = `
      <a href="/schedule">Pianifica sessione</a>
      <button>Invia candidatura</button>
      <span>Avanti</span>
      <button>Aggiungi le selezionate (3)</button>
    `;
    expect(highlightDemoTarget("Pianifica")).toBe(false);
    expect(highlightDemoTarget("Invia")).toBe(false);
    expect(highlightDemoTarget("Avanti|advance")).toBe(false);
    expect(highlightDemoTarget("Aggiungi le selezionate")).toBe(true);
    expect(highlighted()).toEqual(["Aggiungi le selezionate (3)"]);
  });

  it("allows the guide to point to the assistant without exposing other hidden controls", () => {
    document.body.innerHTML = `
      <div data-agent-hidden><button aria-label="Assistente AI">Assistente</button></div>
    `;
    expect(highlightDemoTarget("Assistente")).toBe(false);
    expect(highlightDemoTarget("Assistente|assistant")).toBe(true);
    expect(highlightDemoTarget("Assistente|button")).toBe(false);
  });
});
