import { cleanup, render, screen } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PositionStatusActions } from "@/components/positions/position-status-actions";
import { ApplyFlow } from "@/components/recruiting/apply-flow";
import { CompleteSessionButton } from "@/components/sessions/complete-session-button";
import { ConfirmDialogHost } from "@/components/ui/confirm-dialog";
import { HelpTip } from "@/components/ui/help-tip";
import {
  SortableHandle,
  SortableItem,
  SortableList,
} from "@/components/ui/sortable-list-parts";
import { useState } from "react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/dashboard/sessions/sess-1",
}));

const mockUpdatePositionStatus = vi.fn().mockResolvedValue({ success: true });
vi.mock("@/lib/actions/positions", () => ({
  updatePositionStatusAction: (...args: unknown[]) =>
    mockUpdatePositionStatus(...args),
}));

const mockCompleteSession = vi.fn().mockResolvedValue({ success: true });
vi.mock("@/lib/actions/sessions", () => ({
  completeSessionAction: (...args: unknown[]) => mockCompleteSession(...args),
}));

vi.mock("@/lib/actions/candidates", () => ({
  applyAsCandidateAction: vi.fn().mockResolvedValue({ success: true }),
}));

let approveConfirm = false;
const agent = createAgent({
  allow: (step) => !step.confirm || approveConfirm,
});

afterEach(() => {
  cleanup();
  approveConfirm = false;
  vi.clearAllMocks();
});

function SortableHarness() {
  const [order, setOrder] = useState(["ph-1", "ph-2"]);
  const items = [
    { value: "ph-1", label: "Conoscitivo" },
    { value: "ph-2", label: "Tecnico" },
  ];
  return (
    <SortableList
      aria-label="Ordine fasi"
      value={order}
      items={items}
      onValueChange={setOrder}
      render={<ol />}
    >
      {({ order: current }) =>
        current.map((id) => {
          const item = items.find((i) => i.value === id)!;
          return (
            <SortableItem key={id} value={id} render={<li />}>
              <SortableHandle value={id} aria-label={`Riordina ${item.label}`}>
                {item.label}
              </SortableHandle>
            </SortableItem>
          );
        })
      }
    </SortableList>
  );
}

describe("UI SDK agent readiness across core controls", () => {
  it("exposes human-readable items on SortableList and lets the agent reorder", async () => {
    render(<SortableHarness />);

    const entry = agent
      .snapshot()
      .find((item) => !item.offPage && item.label === "Ordine fasi");
    expect(entry).toBeDefined();
    expect(entry?.items).toEqual([
      { value: "ph-1", label: "Conoscitivo" },
      { value: "ph-2", label: "Tecnico" },
    ]);

    const res = await agent.act({
      steps: [{ ref: "Ordine fasi", action: "move", args: ["ph-2", 0] }],
    });
    expect(res.ok, res.error?.message).toBe(true);
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Tecnico",
      "Conoscitivo",
    ]);
  });

  it("gates closing an open position behind data-agent-confirm", async () => {
    render(
      <PositionStatusActions
        positionId="pos-1"
        status="open"
        hasPhases={true}
      />,
    );

    const closeBtn = agent
      .snapshot()
      .find((entry) => !entry.offPage && entry.label === "Chiudi posizione");
    expect(closeBtn?.confirm).toContain("Chiudere la posizione?");

    approveConfirm = false;
    const refused = await agent.act({
      steps: [{ ref: "Chiudi posizione", action: "press" }],
    });
    expect(refused.ok).toBe(false);
    expect(mockUpdatePositionStatus).not.toHaveBeenCalled();

    approveConfirm = true;
    const allowed = await agent.act({
      steps: [{ ref: "Chiudi posizione", action: "press" }],
    });
    expect(allowed.ok, allowed.error?.message).toBe(true);
    expect(mockUpdatePositionStatus).toHaveBeenCalledWith({
      positionId: "pos-1",
      status: "closed",
    });
  });

  it("gates CompleteSessionButton confirmation behind data-agent-confirm even though destructive is false", async () => {
    render(
      <>
        <ConfirmDialogHost />
        <CompleteSessionButton sessionId="sess-1" />
      </>,
    );

    approveConfirm = false;
    const refused = await agent.act({
      steps: [
        { ref: "Termina la sessione", action: "press" },
        { ref: "Conferma", action: "press" },
      ],
    });
    expect(refused.ok).toBe(false);
    expect(mockCompleteSession).not.toHaveBeenCalled();

    approveConfirm = true;
    const allowed = await agent.act({
      steps: [{ ref: "Conferma", action: "press" }],
    });
    expect(allowed.ok, allowed.error?.message).toBe(true);
    expect(mockCompleteSession).toHaveBeenCalledWith({ sessionId: "sess-1" });
  });

  it("exposes ApplyFlow Stepper to the agent and allows choosing a position and moving to step 2", async () => {
    render(
      <ApplyFlow
        positions={[
          {
            id: "pos-1",
            title: "Senior TypeScript Engineer",
            description: "Costruisci UI accessibili",
            experienceLevel: "Senior",
            skills: ["TypeScript", "React"],
            softSkills: [],
            contractType: "Indeterminato",
          },
        ]}
      />,
    );

    const stepperEntry = agent
      .snapshot()
      .find(
        (entry) =>
          !entry.offPage && entry.label === "Passi della candidatura",
      );
    expect(stepperEntry).toBeDefined();

    const pick = await agent.act({
      steps: [
        { ref: "Candidati per questa posizione", action: "press" },
        { ref: "Continua", action: "press" },
      ],
    });
    expect(pick.ok, pick.error?.message).toBe(true);
    expect(screen.getByText("Ti candidi per")).toBeVisible();
  });

  it("renders HelpTip with HoverCard for guide links and Popover for standalone tips", () => {
    render(
      <div>
        <HelpTip label="Aiuto guida" text="Spiegazione guida" guideSection="arrivo" />
        <HelpTip label="Aiuto semplice" text="Spiegazione semplice" />
      </div>,
    );

    const guideTrigger = screen.getByRole("link", { name: "Aiuto guida" });
    expect(guideTrigger).toHaveAttribute("href", "/guida#arrivo");

    const plainTrigger = screen.getByRole("button", { name: "Aiuto semplice" });
    expect(plainTrigger).toBeInTheDocument();
  });
});
