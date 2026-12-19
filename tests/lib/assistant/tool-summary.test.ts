import {
  describeToolInput,
  describeToolOutput,
} from "@/lib/assistant/tool-summary";
import { describe, expect, it } from "vitest";

describe("describeToolInput", () => {
  it("names the position filters", () => {
    expect(
      describeToolInput("list_positions", { status: "open", search: "Backend" }),
    ).toBe('aperte · "Backend"');
    expect(
      describeToolInput("list_positions", { status: "open", mineOnly: true }),
    ).toBe("solo le mie · aperte");
  });

  it("groups UI actions by verb", () => {
    expect(
      describeToolInput("act", {
        steps: [
          { ref: "Titolo", action: "fill", args: ["x"] },
          { ref: "Descrizione", action: "fill", args: ["y"] },
          { ref: "Crea posizione", action: "press" },
        ],
      }),
    ).toBe("Compila: Titolo, Descrizione · Premi: Crea posizione");
  });

  it("says nothing for calls without meaningful input", () => {
    expect(describeToolInput("snapshot", {})).toBeNull();
    expect(describeToolInput("get_position", { positionId: "cm1" })).toBeNull();
  });

  it("describes candidate, user and plan inputs", () => {
    expect(
      describeToolInput("search_candidates", { search: "Mario Rossi" }),
    ).toBe('"Mario Rossi"');
    expect(
      describeToolInput("list_users", { actor: "interviewer", search: "Giulia" }),
    ).toBe('intervistatori · "Giulia"');
    expect(
      describeToolInput("propose_plan", { title: "Crea posizione Frontend" }),
    ).toBe("Crea posizione Frontend");
  });
});

describe("describeToolOutput", () => {
  it("waits until the call has an output", () => {
    expect(describeToolOutput("snapshot", "input-available", undefined)).toBeNull();
  });

  it("reports a stream error as a failure", () => {
    expect(
      describeToolOutput("act", "output-error", undefined, "Controllo non trovato"),
    ).toEqual({ text: "Controllo non trovato", failed: true });
  });

  it("reports an error returned by the tool as a failure", () => {
    expect(
      describeToolOutput("get_position", "output-available", {
        error: "Posizione non trovata",
      }),
    ).toEqual({ text: "Posizione non trovata", failed: true });
    expect(
      describeToolOutput("act", "output-available", {
        ok: false,
        steps: [],
        error: { code: "not-found", message: 'No component "c83" on the page.' },
      }),
    ).toEqual({
      text: 'No component "c83" on the page.',
      failed: true,
    });
  });

  it("counts controls read and changed", () => {
    expect(
      describeToolOutput("snapshot", "output-available", [{}, {}, {}]),
    ).toEqual({ text: "3 controlli letti nella pagina", failed: false });
    expect(
      describeToolOutput("snapshot", "output-available", {
        controls: [{}, {}],
        links: [{ label: "Modifica", href: "/dashboard/positions/1/edit" }],
      }),
    ).toEqual({
      text: "2 controlli letti e 1 link nella pagina",
      failed: false,
    });
    expect(
      describeToolOutput("act", "output-available", {
        steps: [{ ref: "a", changes: [{}] }, { ref: "b", changes: [] }],
        navigatedTo: "/dashboard/positions/1",
      }),
    ).toEqual({
      text: "1 controllo modificato · ora su /dashboard/positions/1",
      failed: false,
    });
  });

  it("flags a navigation that did not arrive", () => {
    expect(
      describeToolOutput("navigate", "output-available", {
        ok: false,
        arrived: false,
        navigatedTo: "/dashboard",
      }),
    ).toEqual({ text: "Pagina non raggiunta (ancora su /dashboard)", failed: true });
  });

  it("flags suggestions that filled no field", () => {
    expect(
      describeToolOutput("stageSuggestions", "output-available", {
        ok: false,
        appliedCount: 0,
      }),
    ).toEqual({ text: "Nessun campo compilato", failed: true });
  });

  it("sums the pending actions", () => {
    expect(
      describeToolOutput("action_center", "output-available", {
        queues: [{ count: 2 }, { count: 1 }],
      }),
    ).toEqual({ text: "3 attività in 2 elenchi", failed: false });
  });

  it("counts the positions found, beyond the page shown", () => {
    expect(
      describeToolOutput("list_positions", "output-available", {
        summary: "Backend (open, 3 candidati)",
        data: { positions: [{}, {}], totalCount: 5 },
      }),
    ).toEqual({ text: "5 posizioni trovate (2 mostrate)", failed: false });
    expect(
      describeToolOutput("list_sessions", "output-available", {
        data: { sessions: [{}] },
      }),
    ).toEqual({ text: "1 sessione trovata", failed: false });
  });

  it("uses the first line of a detail summary", () => {
    expect(
      describeToolOutput("get_position", "output-available", {
        summary: "**Backend Node** (open)\n- Fasi: 3",
      }),
    ).toEqual({ text: "Backend Node (open)", failed: false });
  });

  it("summarizes lookup and plan outputs", () => {
    expect(
      describeToolOutput("search_candidates", "output-available", {
        data: { candidates: [{}], totalCount: 1 },
      }),
    ).toEqual({ text: "1 candidato trovato", failed: false });
    expect(
      describeToolOutput("list_users", "output-available", {
        data: { users: [{}, {}], totalCount: 2 },
      }),
    ).toEqual({ text: "2 utenti trovati", failed: false });
    expect(
      describeToolOutput("list_path_templates", "output-available", {
        data: { templates: [{}, {}, {}] },
      }),
    ).toEqual({ text: "3 modelli trovati", failed: false });
    expect(
      describeToolOutput("propose_plan", "output-available", {
        plan: { steps: [{}, {}, {}] },
      }),
    ).toEqual({ text: "Piano pronto (3 passaggi)", failed: false });
  });
});
