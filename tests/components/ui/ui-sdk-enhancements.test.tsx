import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "@/components/ui/button";
import { ConfirmDialogHost } from "@/components/ui/confirm-dialog";
import { DeleteWithConfirm } from "@/components/ui/delete-with-confirm";
import { DateTimeField } from "@/components/ui/rhf-inputs";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { PhaseEditDialog } from "@/components/positions/phase-edit-dialog";
import { getUiSdkAgent } from "@/lib/ui-sdk-agent";

const mockRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: mockRefresh,
  }),
  usePathname: () => "/dashboard",
}));

function DateTimeHarness({
  initial = "",
  onSubmit,
}: {
  initial?: string;
  onSubmit: (values: { scheduledAt: string }) => void;
}) {
  const form = useForm<{ scheduledAt: string }>({
    defaultValues: { scheduledAt: initial },
  });

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <DateTimeField control={form.control} name="scheduledAt" required />
      <Button type="submit">Salva sessione</Button>
    </form>
  );
}

describe("UI SDK UX enhancements", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("keeps loading buttons focusable with aria-busy and blocks presses", () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Salva dati
      </Button>,
    );

    const btn = screen.getByRole("button", { name: "Salva dati" });
    expect(btn).toHaveAttribute("aria-busy", "true");
    expect(btn).toHaveAttribute("aria-disabled", "true");
    expect(btn).not.toBeDisabled();

    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("keeps focusableWhenDisabled buttons reachable for tooltips", () => {
    const onClick = vi.fn();
    render(
      <Tooltip delay={0}>
        <TooltipTrigger
          render={
            <Button disabled focusableWhenDisabled onClick={onClick}>
              Aggiungi Codebase
            </Button>
          }
        />
        <TooltipContent>Massimo una domanda Codebase</TooltipContent>
      </Tooltip>,
    );

    const btn = screen.getByRole("button", { name: "Aggiungi Codebase" });
    expect(btn).toHaveAttribute("aria-disabled", "true");
    expect(btn).not.toBeDisabled();

    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("drives DateTimeField through UI SDK agent and submits YYYY-MM-DDTHH:mm", async () => {
    const agent = getUiSdkAgent()!;
    const onSubmit = vi.fn();
    render(<DateTimeHarness onSubmit={onSubmit} />);

    const snapshot = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more");
    const labels = snapshot.map((entry) => entry.label);
    expect(labels).toContain("Data");
    expect(labels).toContain("Ora");
    expect(labels).toContain("Salva sessione");

    const result = await agent.act({
      steps: [
        { ref: "Data", action: "setValue", args: ["2026-12-20"] },
        { ref: "Ora", action: "setValue", args: ["14:30"] },
        { ref: "Salva sessione", action: "press" },
      ],
    });
    expect(result.ok, result.error?.message).toBe(true);

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        { scheduledAt: "2026-12-20T14:30" },
        expect.anything(),
      );
    });
  });

  it("mounts one shared AlertDialog for multiple DeleteWithConfirm rows", async () => {
    const deleteFirst = vi.fn(async () => ({ success: true as const }));
    const deleteSecond = vi.fn(async () => ({ success: true as const }));

    render(
      <>
        <ConfirmDialogHost />
        <DeleteWithConfirm
          deleteAction={deleteFirst}
          title="Elimina TypeScript?"
          label="Elimina TypeScript"
        />
        <DeleteWithConfirm
          deleteAction={deleteSecond}
          title="Elimina Python?"
          label="Elimina Python"
        />
      </>,
    );

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Elimina Python" }));
    expect(await screen.findByText("Elimina Python?")).toBeInTheDocument();
    expect(screen.getAllByRole("alertdialog")).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Annulla" }));
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(deleteSecond).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Elimina TypeScript" }));
    expect(await screen.findByText("Elimina TypeScript?")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Conferma eliminazione" }),
      );
    });

    await waitFor(() => {
      expect(deleteFirst).toHaveBeenCalledTimes(1);
    });
    expect(deleteSecond).not.toHaveBeenCalled();
  });

  it("blocks outside-press dismissal on PhaseEditDialog when form is dirty", async () => {
    const save = vi.fn(async () => ({ success: true as const }));

    render(
      <PhaseEditDialog
        phase={{ id: "phase-1", name: "Colloquio tecnico", type: "technical" }}
        save={save}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Rinomina" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toBeInTheDocument();

    const nameInput = screen.getByLabelText(/Nome della fase/i);
    fireEvent.input(nameInput, { target: { value: "Architettura" } });
    fireEvent.change(nameInput, { target: { value: "Architettura" } });

    fireEvent.pointerDown(document.body);
    fireEvent.mouseDown(document.body);
    fireEvent.click(document.body);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(nameInput).toHaveValue("Architettura");
  });
});
