import { SessionFeedbackForm } from "@/components/sessions/session-feedback-form";
import { saveSessionFeedbackDraftAction } from "@/lib/actions/session-feedback";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/lib/actions/session-feedback", () => ({
  saveSessionFeedbackDraftAction: vi.fn(async () => ({ success: true })),
  submitSessionFeedbackAction: vi.fn(async () => ({ success: true })),
}));

const closing = {
  sessionId: "sess-1",
  sessionStatus: "completed",
  hasExercise: true,
  engagementType: "internal" as const,
  phaseName: "Tecnico",
  candidateFirstName: "Elena",
  ownerName: "Anna Conti",
  items: [
    {
      id: "i-1",
      text: "Verifica architettura",
      checked: true,
      note: "Chiara",
      source: "phase" as const,
      kind: "checklist" as const,
    },
  ],
  notes: null,
  opinion: null,
  exerciseOutcome: null,
  practicalInfo: null,
};

describe("SessionFeedbackForm", () => {
  it("opens the notes of the call to read and saves a correction by itself", async () => {
    vi.mocked(saveSessionFeedbackDraftAction).mockClear();
    render(<SessionFeedbackForm {...closing} />);
    expect(screen.getByText("Chiara")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Nota: Verifica architettura" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Salva bozza" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Correggi" }));
    fireEvent.change(
      screen.getByRole("textbox", { name: "Nota: Verifica architettura" }),
      { target: { value: "Molto chiara" } },
    );
    await waitFor(
      () =>
        expect(saveSessionFeedbackDraftAction).toHaveBeenCalledWith(
          expect.objectContaining({
            sessionId: "sess-1",
            items: [{ id: "i-1", checked: true, note: "Molto chiara" }],
          }),
        ),
      { timeout: 2000 },
    );
    expect(await screen.findByText("Salvato da solo")).toBeInTheDocument();
  });

  it("does not save anything just by opening", async () => {
    vi.mocked(saveSessionFeedbackDraftAction).mockClear();
    const { unmount } = render(<SessionFeedbackForm {...closing} />);
    await new Promise((resolve) => setTimeout(resolve, 20));
    unmount();
    expect(saveSessionFeedbackDraftAction).not.toHaveBeenCalled();
  });

  it("asks only for what is missing and says who decides", async () => {
    render(<SessionFeedbackForm {...closing} />);
    const send = screen.getByRole("button", { name: "Invia" });
    expect(screen.getByText(/La decisione resta a Anna Conti/)).toBeInTheDocument();
    expect(
      screen.getByText(/per inviare indica com’è andato l’esercizio e se andresti avanti/),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Con dubbi" }));
    expect(
      await screen.findByText(/per inviare indica com’è andato l’esercizio/),
    ).toBeInTheDocument();
    expect(send).toBeDisabled();
    fireEvent.click(screen.getByRole("radio", { name: "Positivo" }));
    await waitFor(() => expect(send).toBeEnabled());
  });

  it("adds a colleague's new question without losing the local edits", async () => {
    const { rerender } = render(<SessionFeedbackForm {...closing} />);
    fireEvent.change(screen.getByRole("textbox", { name: /Perché/ }), {
      target: { value: "Solida" },
    });
    rerender(
      <SessionFeedbackForm
        {...closing}
        items={[
          ...closing.items,
          {
            id: "i-2",
            text: "Domanda nuova",
            checked: false,
            note: null,
            source: "session",
            kind: "question",
          },
        ]}
      />,
    );
    expect(await screen.findByText("Domanda nuova")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /Perché/ })).toHaveValue("Solida");
  });

  it("groups items by checklist, phase questions and personalized questions and warns while in progress", () => {
    render(
      <SessionFeedbackForm
        sessionId="sess-1"
        sessionStatus="in_progress"
        hasExercise={false}
        engagementType="internal"
        phaseName="Tecnico"
        candidateFirstName="Elena"
        ownerName="Anna Conti"
        opinion={null}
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

    expect(screen.getByText("Da verificare")).toBeInTheDocument();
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
