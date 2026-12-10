import { AssistantToolStep } from "@/components/dashboard/assistant-tool-step";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

describe("AssistantToolStep", () => {
  it("shows what the step asked for next to its label", () => {
    render(
      <AssistantToolStep
        name="list_positions"
        label="Ricerca posizioni"
        state="input-available"
        input={{ status: "open" }}
        output={undefined}
      />,
    );

    expect(screen.getByRole("button")).toHaveTextContent(
      "Ricerca posizioni· aperte",
    );
  });

  it("opens on the result once the step is done", () => {
    render(
      <AssistantToolStep
        name="snapshot"
        label="Lettura pagina"
        state="output-available"
        input={{}}
        output={[{}, {}]}
      />,
    );

    fireEvent.click(screen.getByRole("button"));
    expect(
      screen.getByText("Risultato: 2 controlli letti nella pagina"),
    ).toBeVisible();
  });

  it("shows the error of a failed step", () => {
    render(
      <AssistantToolStep
        name="act"
        label="Azione UI"
        state="output-error"
        input={{ steps: [{ ref: "Titolo", action: "fill" }] }}
        output={undefined}
        errorText="Controllo non trovato"
      />,
    );

    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByText("Errore: Controllo non trovato")).toBeVisible();
  });
});
