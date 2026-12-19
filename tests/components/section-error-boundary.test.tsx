import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SectionErrorBoundary } from "@/components/section-error-boundary";

function Broken(): never {
  throw new Error("boom");
}

describe("SectionErrorBoundary", () => {
  afterEach(() => vi.restoreAllMocks());

  it("keeps the rest of the page and offers a retry", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <>
        <p>Resto della pagina</p>
        <SectionErrorBoundary title="Candidati non disponibili">
          <Broken />
        </SectionErrorBoundary>
      </>,
    );
    expect(screen.getByText("Resto della pagina")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Candidati non disponibili",
    );
    expect(screen.getByRole("button", { name: "Riprova" })).toBeEnabled();
  });
});
