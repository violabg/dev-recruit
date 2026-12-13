import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfirmDialogHost } from "@/components/ui/confirm-dialog";
import { ReferenceDataForm } from "@/components/reference-data/reference-data-form";

const createAction = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/dashboard",
}));

vi.mock("@/lib/actions/reference-data", () => ({
  createReferenceDataAction: (input: unknown) => createAction(input),
  updateReferenceDataAction: vi.fn(),
}));

function submit(label: string) {
  fireEvent.change(screen.getByLabelText(/Etichetta/), { target: { value: label } });
  fireEvent.click(screen.getByRole("button", { name: "Crea" }));
}

describe("ReferenceDataForm", () => {
  afterEach(() => vi.clearAllMocks());

  it("adds a close spelling only after confirmation", async () => {
    const onSuccess = vi.fn();
    createAction
      .mockResolvedValueOnce({ success: true, unconfirmed: { kind: "similar", label: "Kotlin" } })
      .mockResolvedValueOnce({ success: true });
    render(
      <>
        <ReferenceDataForm category="programmingLanguage" onSuccess={onSuccess} />
        <ConfirmDialogHost />
      </>,
    );

    submit("Kotiln");
    expect(await screen.findByText("Forse intendi «Kotlin»?")).toBeInTheDocument();
    expect(createAction).toHaveBeenCalledTimes(1);
    expect(createAction).toHaveBeenLastCalledWith(expect.objectContaining({ label: "Kotiln", confirmed: false }));
    expect(onSuccess).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Aggiungi comunque" }));
    await waitFor(() =>
      expect(createAction).toHaveBeenLastCalledWith(expect.objectContaining({ label: "Kotiln", confirmed: true })),
    );
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
  });

  it("does not add a known other name when the warning is dismissed", async () => {
    createAction.mockResolvedValueOnce({ success: true, unconfirmed: { kind: "alias", label: "PostgreSQL" } });
    render(
      <>
        <ReferenceDataForm category="database" />
        <ConfirmDialogHost />
      </>,
    );

    submit("Postgres");
    expect(await screen.findByText("«PostgreSQL» è già nell'elenco")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Annulla" }));
    await waitFor(() => expect(screen.queryByText("«PostgreSQL» è già nell'elenco")).not.toBeInTheDocument());
    expect(createAction).toHaveBeenCalledTimes(1);
  });
});
