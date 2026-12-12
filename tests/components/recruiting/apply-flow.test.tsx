import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ApplyFlow } from "@/components/recruiting/apply-flow";

vi.mock("@/lib/actions/candidates", () => ({
  applyAsCandidateAction: vi.fn(),
}));

it("retains a draft and file when returning to the job picker", async () => {
  const { container } = render(
    <ApplyFlow
      positions={[
        {
          id: "p",
          title: "Backend",
          experienceLevel: "Senior",
          contractType: null,
          skills: [],
          softSkills: [],
          description: null,
        },
      ]}
    />,
  );
  fireEvent.click(await screen.findByText("Candidati per questa posizione"));
  fireEvent.click(screen.getByText("Continua"));
  const field =
    container.querySelector<HTMLInputElement>('[name="firstName"]')!;
  fireEvent.change(field, { target: { value: "Esempio" } });
  const file = new File(["test"], "esempio.pdf", { type: "application/pdf" });
  fireEvent.change(container.querySelector('input[type="file"]')!, {
    target: { files: [file] },
  });
  fireEvent.click(screen.getByText("Aggiungi altre posizioni"));
  expect(screen.getByText("Posizioni aperte")).toHaveFocus();
  fireEvent.click(screen.getByText("Continua"));
  expect(screen.getByText("Ti candidi per")).toHaveFocus();
  expect(screen.getByDisplayValue("Esempio")).toBeVisible();
  expect(screen.getByText("esempio.pdf")).toBeVisible();
});
