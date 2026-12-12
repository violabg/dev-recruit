import { act, fireEvent, render, screen } from "@testing-library/react";
import { createAgent } from "@ui-sdk/core/agent";
import { useState } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  SortableHandle,
  SortableItem,
  SortableList,
} from "@/components/ui/sortable-list-parts";

const ITEMS = [
  { id: "a", label: "Screening" },
  { id: "b", label: "Tecnico" },
  { id: "c", label: "Offerta" },
];

function Harness({
  initial = ["a", "b", "c"],
  onOrder,
  disabled = false,
}: {
  initial?: string[];
  onOrder?: (next: string[]) => void;
  disabled?: boolean;
}) {
  const [ids, setIds] = useState(initial);
  const byId = new Map(ITEMS.map((i) => [i.id, i]));

  return (
    <SortableList
      aria-label="Fasi"
      value={ids}
      disabled={disabled}
      onValueChange={(next) => {
        setIds(next);
        onOrder?.(next);
      }}
      render={<ol />}
    >
      {({ order }) =>
        order.map((id) => {
          const item = byId.get(id)!;
          return (
            <SortableItem key={id} value={id} render={<li />}>
              <SortableHandle value={id} aria-label={`Riordina ${item.label}`}>
                ::
              </SortableHandle>
              <span>{item.label}</span>
            </SortableItem>
          );
        })
      }
    </SortableList>
  );
}

describe("SortableList", () => {
  it("reorders with keyboard Space, ArrowDown, Space and cancels on Escape", () => {
    const onOrder = vi.fn();
    render(<Harness onOrder={onOrder} />);

    const firstHandle = screen.getByRole("button", {
      name: "Riordina Screening",
    });
    firstHandle.focus();

    fireEvent.keyDown(firstHandle, { key: " " });
    expect(firstHandle).toHaveAttribute("aria-pressed", "true");

    fireEvent.keyDown(firstHandle, { key: "ArrowDown" });
    fireEvent.keyDown(firstHandle, { key: " " });

    expect(onOrder).toHaveBeenLastCalledWith(["b", "a", "c"]);
    expect(firstHandle).toHaveAttribute("aria-pressed", "false");

    fireEvent.keyDown(firstHandle, { key: " " });
    fireEvent.keyDown(firstHandle, { key: "ArrowDown" });
    fireEvent.keyDown(firstHandle, { key: "Escape" });

    expect(onOrder).toHaveBeenCalledTimes(1);
    expect(firstHandle).toHaveAttribute("aria-pressed", "false");
  });

  it("supports agent move action", async () => {
    const onOrder = vi.fn();
    render(<Harness onOrder={onOrder} />);
    const agent = createAgent();

    const entry = agent.snapshot().find((c) => c.label === "Fasi");
    expect(entry).toBeDefined();
    expect(entry?.actions).toContain("move");

    await act(async () => {
      const result = await agent.act({
        steps: [{ ref: "Fasi", action: "move", args: ["c", 0] }],
      });
      expect(result.ok).toBe(true);
    });

    expect(onOrder).toHaveBeenCalledWith(["c", "a", "b"]);
  });

  it("renders on the server without throwing", () => {
    const html = renderToString(<Harness />);
    expect(html).toContain("Screening");
    expect(html).toContain("Offerta");
  });
});
