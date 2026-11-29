import { describe, expect, it, vi } from "vitest";
import type {
  ActionCenterWidget,
  DraftPreviewWidget,
} from "@/lib/mcp/widgets/types";
import {
  isWidgetModel,
  renderMessage,
  renderWidget,
  type WidgetActions,
} from "../../mcp-apps/src/render";

const actions = (): WidgetActions => ({
  open: vi.fn(),
  ask: vi.fn(),
  call: vi.fn().mockResolvedValue({ ok: true, text: "", widget: null }),
});

const actionCenter: ActionCenterWidget = {
  kind: "action-center",
  title: "Le mie azioni",
  mineOnly: false,
  queues: [
    {
      key: "triage",
      title: "CV da valutare",
      short: "CV",
      empty: "Nessun CV",
      rows: [
        {
          title: "Elena Ricci",
          meta: "Backend",
          url: "https://app.example.com/dashboard/applications/app-1",
        },
      ],
    },
    {
      key: "feedbackToWrite",
      title: "Riscontri da scrivere",
      short: "Riscontri",
      empty: "Nessun riscontro",
      rows: [],
    },
  ],
  url: "https://app.example.com/dashboard",
};

const draft: DraftPreviewWidget = {
  kind: "draft-preview",
  draft: "position",
  eyebrow: "Bozza di posizione",
  title: "Backend",
  status: { label: "Bozza", tone: "pending" },
  facts: [{ label: "Livello", value: "senior" }],
  sections: [{ title: "Competenze", items: ["Node.js"] }],
  note: "La posizione è salvata in bozza.",
  confirm: {
    label: "Pubblica la posizione",
    tool: "publish_draft",
    arguments: { kind: "position", id: "pos-1" },
  },
  url: "https://app.example.com/dashboard/positions/pos-1",
};

describe("isWidgetModel", () => {
  it("accepts the shipped widget kinds", () => {
    expect(isWidgetModel(actionCenter)).toBe(true);
    expect(isWidgetModel(draft)).toBe(true);
    expect(
      isWidgetModel({
        kind: "position",
        title: "",
        status: { label: "", tone: "muted" },
        facts: [],
        skills: [],
        softSkills: [],
        pipeline: [],
        closedCount: 0,
        applications: [],
        url: "",
      }),
    ).toBe(true);
  });

  it("refuses a removed or unknown kind", () => {
    expect(isWidgetModel({ kind: "interview-prep" })).toBe(false);
    expect(isWidgetModel({ kind: "schedule-form" })).toBe(false);
    expect(isWidgetModel(null)).toBe(false);
    expect(isWidgetModel("action-center")).toBe(false);
  });
});

describe("renderWidget", () => {
  it("renders the action center with the pending queues only", () => {
    const element = renderWidget(actionCenter, actions());
    expect(element.textContent).toContain("Le mie azioni");
    expect(element.textContent).toContain("CV da valutare");
    expect(element.textContent).toContain("Elena Ricci");
    expect(element.textContent).toContain("A posto: riscontri da scrivere.");
  });

  it("renders the draft with its confirm button", () => {
    const element = renderWidget(draft, actions());
    expect(element.textContent).toContain("Bozza di posizione");
    expect(element.textContent).toContain("Pubblica la posizione");
    expect(element.textContent).toContain("La posizione è salvata in bozza.");
  });

  it("calls the app-only tool when the confirmation is pressed", async () => {
    const widgetActions = actions();
    const element = renderWidget(draft, widgetActions);
    const button = Array.from(element.querySelectorAll("button")).find(
      (candidate) => candidate.textContent === "Pubblica la posizione",
    );
    expect(button).toBeDefined();
    button?.click();
    await Promise.resolve();
    expect(widgetActions.call).toHaveBeenCalledWith("publish_draft", {
      kind: "position",
      id: "pos-1",
    });
  });
});

describe("renderMessage", () => {
  it("renders a plain message card", () => {
    expect(renderMessage("Caricamento…").textContent).toBe("Caricamento…");
  });
});
