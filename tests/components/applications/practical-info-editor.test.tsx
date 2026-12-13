import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfirmDialogHost } from "@/components/ui/confirm-dialog";
import { PracticalInfoEditor } from "@/components/applications/practical-info-editor";

const mockRefresh = vi.fn();
const importAction = vi.fn(async (_input: unknown) => ({ success: true as const, data: undefined }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: mockRefresh }),
  usePathname: () => "/dashboard",
}));

vi.mock("@/lib/actions/applications", () => ({
  importPracticalInfoValueAction: (input: unknown) => importAction(input),
  updateApplicationPracticalInfoAction: vi.fn(),
}));

describe("PracticalInfoEditor import", () => {
  afterEach(() => vi.clearAllMocks());

  it("imports one reported value only after confirmation", async () => {
    render(
      <>
        <PracticalInfoEditor
          applicationId="app-1"
          initial={{ noticePeriod: "1 mese" }}
          engagementType="internal"
          reported={[
            {
              feedbackId: "fb-1",
              interviewerName: "Laura",
              info: { noticePeriod: "2 mesi", location: "Milano" },
            },
          ]}
        />
        <ConfirmDialogHost />
      </>,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Importa preavviso da Laura" }),
    );
    expect(importAction).not.toHaveBeenCalled();
    expect(await screen.findByText(/"2 mesi" indicato da Laura/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Importa" }));
    await waitFor(() =>
      expect(importAction).toHaveBeenCalledWith({
        applicationId: "app-1",
        feedbackId: "fb-1",
        field: "noticePeriod",
      }),
    );
  });
});
