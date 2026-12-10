import { AssistantReasoning } from "@/components/dashboard/assistant-reasoning";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

const trigger = () => screen.getByRole("button");

describe("AssistantReasoning", () => {
  it("is open with a thinking label while the model reasons", () => {
    render(<AssistantReasoning text="Cerco le posizioni" streaming />);

    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    expect(trigger()).toHaveTextContent("Sto ragionando...");
    expect(screen.getByText("Cerco le posizioni")).toBeVisible();
  });

  it("collapses on its own once reasoning is done", () => {
    const { rerender } = render(
      <AssistantReasoning text="Cerco le posizioni" streaming />,
    );
    rerender(<AssistantReasoning text="Cerco le posizioni" streaming={false} />);

    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    expect(trigger()).toHaveTextContent("Ragionamento");
  });

  it("keeps the viewer's choice after it is toggled", () => {
    const { rerender } = render(
      <AssistantReasoning text="Cerco le posizioni" streaming={false} />,
    );
    fireEvent.click(trigger());
    expect(trigger()).toHaveAttribute("aria-expanded", "true");

    rerender(<AssistantReasoning text="Cerco le posizioni" streaming={false} />);
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
  });
});
