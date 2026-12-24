import {
  PracticalInfoSummary,
  SubmittedFeedbacks,
  type SubmittedFeedback,
} from "@/components/sessions/submitted-feedbacks";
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

describe("SubmittedFeedbacks", () => {
  const feedback = (id: string, checked: boolean): SubmittedFeedback => ({
    id,
    interviewerId: id,
    interviewerName: `Persona ${id}`,
    submittedAt: new Date("2026-12-10T10:00:00.000Z"),
    notes: null,
    opinion: null,
  exerciseOutcome: null,
    practicalInfo: null,
    exerciseScore: null,
    exerciseScores: null,
    exerciseProposals: null,
    items: [
      { text: "Accessibilità", kind: "checklist", checked, note: null },
      { text: "Test", kind: "checklist", checked: false, note: null },
    ],
  });

  it("shows the items left out and what nobody covered", () => {
    render(
      <SubmittedFeedbacks
        feedbacks={[feedback("a", true), feedback("b", false)]}
        panelSize={2}
        viewerId="b"
      />,
    );

    expect(screen.getAllByText("Non verificato")).toHaveLength(3);
    expect(screen.getByText("Da chiarire:")).toBeInTheDocument();
    expect(screen.getByText("(tu)")).toBeInTheDocument();
  });

  it("keeps each answer's detail closed, with the points beside the AI proposal", () => {
    render(
      <SubmittedFeedbacks
        feedbacks={[
          {
            ...feedback("a", true),
            exerciseScores: { q1: { score: 8 } },
            exerciseProposals: {
              q1: { score: 6, evaluation: "Manca un caso", strengths: ["Chiaro"], weaknesses: ["Breve"] },
            },
          },
        ]}
        panelSize={1}
        answers={[{ id: "q1", question: "Spiega", answer: "Testo" }]}
      />,
    );

    const detail = screen.getByText("1. Spiega").closest("details")!;
    expect(detail.open).toBe(false);
    expect(detail).toHaveTextContent("Risposta: Testo");
    expect(detail).toHaveTextContent("Persona a · 8/10");
    expect(detail).toHaveTextContent("Proposta dell'AI · 6/10");
    expect(detail).toHaveTextContent("Manca un caso");
  });

  it("does not call anything a gap while a feedback is missing", () => {
    render(
      <SubmittedFeedbacks feedbacks={[feedback("a", true)]} panelSize={2} />,
    );

    expect(screen.getAllByText("Non verificato")).toHaveLength(1);
    expect(screen.queryByText("Da chiarire:")).not.toBeInTheDocument();
  });
});
