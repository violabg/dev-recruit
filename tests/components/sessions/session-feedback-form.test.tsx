import { SessionFeedbackForm } from "@/components/sessions/session-feedback-form";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

describe("SessionFeedbackForm", () => {
  it("groups items by checklist, phase questions and personalized questions and warns while in progress", () => {
    render(
      <SessionFeedbackForm
        sessionId="sess-1"
        sessionStatus="in_progress"
        hasExercise={false}
        engagementType="internal"
        phaseName="Tecnico"
        candidateFirstName="Elena"
        items={[
          {
            id: "i-1",
            text: "Verifica architettura",
            checked: false,
            note: null,
            source: "phase",
            kind: "checklist",
          },
          {
            id: "i-2",
            text: "Come gestisci le migrazioni?",
            checked: false,
            note: null,
            source: "phase",
            kind: "question",
          },
          {
            id: "i-3",
            text: "Racconta il progetto X sul CV",
            checked: false,
            note: null,
            source: "session",
            kind: "question",
          },
        ]}
        notes={null}
        exerciseOutcome={null}
        practicalInfo={null}
      />,
    );

    expect(screen.getByText("Checklist e note")).toBeInTheDocument();
    expect(screen.getByText("Per tutti i candidati di Tecnico")).toBeInTheDocument();
    expect(screen.getByText("Solo per Elena")).toBeInTheDocument();
    expect(
      screen.getByText(/La sessione è ancora in corso/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Termina la sessione" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Invia" })).toBeDisabled();
  });
});
