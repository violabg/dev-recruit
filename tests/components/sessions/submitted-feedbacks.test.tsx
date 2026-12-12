import { PracticalInfoSummary } from "@/components/sessions/submitted-feedbacks";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

describe("PracticalInfoSummary", () => {
  it("renders nothing when the interviewer filled no practical field", () => {
    const { container } = render(
      <PracticalInfoSummary info={{ noticePeriod: "", location: "" }} />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("lists only the fields the interviewer filled", () => {
    render(
      <PracticalInfoSummary
        info={{ expectedCompensation: 45000, workMode: "hybrid" }}
      />,
    );

    expect(screen.getByText("Informazioni pratiche")).toBeInTheDocument();
    expect(screen.getByText("Retribuzione attesa: 45000 €")).toBeInTheDocument();
    expect(screen.getByText("Modalità: Ibrido")).toBeInTheDocument();
    expect(screen.queryByText(/Preavviso/)).not.toBeInTheDocument();
  });
});
