import { AssistantMarkdown } from "@/components/dashboard/assistant-markdown";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

describe("AssistantMarkdown", () => {
  it("renders inline bold, italic, and code tokens", () => {
    render(
      <AssistantMarkdown content="Ecco **13 posizioni** in *corso* su `/dashboard/positions`." />,
    );

    expect(screen.getByText("13 posizioni").tagName).toBe("STRONG");
    expect(screen.getByText("corso").tagName).toBe("EM");
    expect(screen.getByText("/dashboard/positions").tagName).toBe("CODE");
  });

  it("renders Markdown tables as real HTML tables", () => {
    render(
      <AssistantMarkdown
        content={[
          "Posizioni aperte:",
          "",
          "| Posizione | Candidati |",
          "|---|---|",
          "| **Frontend** | 3 |",
          "| Backend | 0 |",
        ].join("\n")}
      />,
    );

    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Posizione" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Candidati" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Frontend" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "3" })).toBeInTheDocument();
  });

  it("renders bullet and numbered lists", () => {
    render(
      <AssistantMarkdown
        content={["- Prima voce", "- Seconda voce", "", "1. Passo uno", "2. Passo due"].join("\n")}
      />,
    );

    expect(screen.getByText("Prima voce").closest("ul")).not.toBeNull();
    expect(screen.getByText("Passo uno").closest("ol")).not.toBeNull();
  });
});
