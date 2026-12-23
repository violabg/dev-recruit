import { SessionFeedbackForm } from "@/components/sessions/session-feedback-form";
import { SessionQuestionsEditor } from "@/components/sessions/session-questions-editor";
import { PhasePreparationForm } from "@/components/positions/phase-preparation-form";
import {
  saveSessionFeedbackDraftAction,
  submitSessionFeedbackAction,
} from "@/lib/actions/session-feedback";
import { saveSessionQuestionsAction } from "@/lib/actions/sessions";
import { savePhasePreparationAction } from "@/lib/actions/phase-preparations";
import { createAgent } from "@ui-sdk/core/agent";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => "/",
}));
vi.mock("@/lib/actions/session-feedback", () => ({
  saveSessionFeedbackDraftAction: vi.fn(async () => ({ success: true })),
  submitSessionFeedbackAction: vi.fn(async () => ({ success: true })),
}));
vi.mock("@/lib/actions/sessions", () => ({
  generateSessionQuestionsAction: vi.fn(async () => ({
    success: true,
    questions: [
      {
        text: "Come hai gestito il progetto?",
        origin: "cv",
        sourceRef: "Progetto",
      },
    ],
  })),
  saveSessionQuestionsAction: vi.fn(async () => ({ success: true })),
}));
vi.mock("@/lib/actions/phase-preparations", () => ({
  generatePhasePreparationAction: vi.fn(async () => ({
    success: true,
    items: [
      { kind: "checklist", text: "Controlla accessibilità" },
      { kind: "question", text: "Come testi un dialog?" },
    ],
  })),
  savePhasePreparationAction: vi.fn(async () => ({
    success: true,
    version: 3,
    interviewerIds: ["a"],
  })),
}));

it("keeps a generated phase proposal and its version separate from personal questions", async () => {
  render(
    <PhasePreparationForm
      positionPhaseId="phase"
      version={2}
      items={[]}
      interviewers={[{ userId: "a", name: "Anna" }]}
      ownerName="Anna"
      users={[{ id: "a", name: "Anna", email: "anna@spindox.it" }]}
    />,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Proponi checklist e domande con AI" }),
  );
  await screen.findByText("Requisiti soddisfatti");
  fireEvent.click(
    screen.getByRole("button", { name: "Salva la preparazione" }),
  );
  await waitFor(() =>
    expect(savePhasePreparationAction).toHaveBeenCalledWith(
      expect.objectContaining({
        version: 2,
        items: [
          {
            kind: "checklist",
            text: "Controlla accessibilità",
            origin: "position",
          },
          {
            kind: "question",
            text: "Come testi un dialog?",
            origin: "position",
          },
        ],
      }),
    ),
  );
});

it("opens a prepared phase to read and drops the edits on Annulla", () => {
  render(
    <PhasePreparationForm
      positionPhaseId="phase"
      version={2}
      items={[
        { id: "i", kind: "checklist", origin: "manual", text: "Verifica REST", order: 0 },
      ]}
      interviewers={[{ userId: "a", name: "Anna" }]}
      ownerName="Anna"
      users={[{ id: "a", name: "Anna", email: "anna@example.com" }]}
    />,
  );
  expect(screen.getByText("Pronta")).toBeInTheDocument();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Modifica" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Voce 1" }), {
    target: { value: "Altro testo" },
  });
  expect(screen.getByText("Modifiche non salvate")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Annulla" }));
  expect(screen.getByText("Verifica REST")).toBeInTheDocument();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
});

it("only reads the phase when the viewer cannot prepare it", () => {
  render(
    <PhasePreparationForm
      positionPhaseId="phase"
      version={0}
      items={[]}
      interviewers={[]}
      ownerName="Anna Conti"
      users={[]}
      canPrepare={false}
      canEditInterviewers={false}
    />,
  );
  expect(screen.getByText(/tocca a Anna Conti/)).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("keeps the CV source when an assistant edits a generated question before saving", async () => {
  render(
    <SessionQuestionsEditor
      title="Solo per Elena"
      shared={<p>Domande comuni</p>}
      items={[]}
      sessionId="session"
      editable
      cv={{ usable: true, kind: "pdf" }}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Genera dal CV" }));
  await screen.findByDisplayValue("Come hai gestito il progetto?");
  fireEvent.click(screen.getByRole("button", { name: "Aggiungi le selezionate (1)" }));
  await waitFor(() => expect(screen.queryByText("Proposta dal CV")).toBeNull());
  const result = await createAgent().act({
    steps: [
      {
        ref: "Domanda 1",
        action: "setValue",
        args: ["Come hai progettato i test?"],
      },
    ],
  });
  expect(result.error).toBeUndefined();
  fireEvent.click(screen.getByRole("button", { name: "Salva domande" }));
  await waitFor(() =>
    expect(saveSessionQuestionsAction).toHaveBeenCalledWith({
      sessionId: "session",
      questions: [
        {
          text: "Come hai progettato i test?",
          origin: "cv",
          sourceRef: "Progetto",
        },
      ],
    }),
  );
});

it("turns off the CV proposal and says why when the CV cannot be read", () => {
  render(
    <SessionQuestionsEditor
      title="Solo per Elena"
      shared={<p>Domande comuni</p>}
      items={[]}
      sessionId="session"
      editable
      cv={{ usable: false, reason: "Il candidato non ha un CV: inserisci le domande a mano." }}
    />,
  );
  expect(screen.getByRole("button", { name: "Genera dal CV" })).toBeDisabled();
  expect(screen.getByText("Il candidato non ha un CV: inserisci le domande a mano.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Aggiungi domanda" })).toBeEnabled();
});

it("saves a draft without an outcome and submits the SDK-selected personal outcome separately", async () => {
  render(
    <SessionFeedbackForm
      sessionId="s"
      sessionStatus="completed"
      hasExercise
      engagementType="internal"
      phaseName="Tecnico"
      candidateFirstName="Elena"
      items={[]}
      notes={null}
      exerciseOutcome={null}
      practicalInfo={null}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Salva bozza" }));
  await waitFor(() =>
    expect(saveSessionFeedbackDraftAction).toHaveBeenCalledOnce(),
  );
  const agent = createAgent();
  const result = await agent.act({
    steps: [
      { ref: "Esito dell'esercizio", action: "setValue", args: ["partial"] },
    ],
  });
  expect(result.error).toBeUndefined();
  await waitFor(() => expect(screen.getByRole("radio", { name: "Parziale" })).toBeChecked());
  const send = screen.getByRole("button", { name: "Invia" });
  expect(send).toHaveAttribute("data-agent-confirm");
  // The draft save may still be pending: the button takes the click once it is free
  await waitFor(() => expect(send).toBeEnabled());
  fireEvent.click(send);
  await waitFor(() =>
    expect(submitSessionFeedbackAction).toHaveBeenCalledWith(
      expect.objectContaining({ exerciseOutcome: "partial", sessionId: "s" }),
    ),
  );
});

it("lets the interviewer return to the unsaved score before submitting", async () => {
  const { ConfirmDialogHost } = await import("@/components/ui/confirm-dialog");
  vi.mocked(submitSessionFeedbackAction).mockClear();
  render(
    <>
      <ConfirmDialogHost />
      <SessionFeedbackForm
        sessionId="s"
        sessionStatus="completed"
        hasExercise
        engagementType="internal"
        phaseName="Tecnico"
        candidateFirstName="Elena"
        items={[]}
        notes={null}
        exerciseOutcome="positive"
        practicalInfo={null}
        attempt={{
          id: "a",
          questions: [
            {
              dbId: "q",
              question: "Esempio?",
              type: "open_question",
              keywords: [],
            },
          ],
          answers: { q: "Risposta" },
          status: "completed",
          evaluation: null,
          codebaseStartedAt: null,
        }}
      />
    </>,
  );
  fireEvent.click(screen.getByRole("radio", { name: "7" }));
  fireEvent.click(screen.getByRole("button", { name: "Invia" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Torna alla valutazione" }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );
  expect(submitSessionFeedbackAction).not.toHaveBeenCalled();
  expect(screen.getByRole("radio", { name: "7" })).toBeChecked();
});
