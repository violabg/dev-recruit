import { SessionLiveMode } from "@/components/sessions/session-live-mode";
import type { SessionLiveView } from "@/lib/data/sessions";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const baseSession = (
  overrides: Partial<SessionLiveView> = {},
): SessionLiveView => ({
  id: "sess-1",
  applicationId: "app-1",
  status: "in_progress",
  scheduledAt: new Date("2026-11-18T10:00:00.000Z"),
  durationMinutes: 60,
  meetingUrl: "https://example.com/meet",
  sequence: 0,
  candidate: {
    id: "cand-1",
    firstName: "Elena",
    lastName: "Ricci",
    resumeUrl: null,
  },
  applicationForm: { email: "elena@example.com" },
  position: {
    id: "pos-1",
    title: "Backend",
    engagementType: "internal",
    owner: { id: "user-owner", name: "Anna Conti" },
  },
  phase: { id: "phase-1", name: "Tecnico", type: "technical" },
  checklist: [],
  questions: [],
  personalizedQuestions: [],
  exercise: null,
  interviewers: [{ userId: "user-1", name: "Marco Rossi" }],
  myFeedback: {
    id: "fb-1",
    status: "draft",
    submittedAt: null,
    notes: "",
    exerciseOutcome: null,
    practicalInfo: null,
    exerciseScores: null,
    exerciseScore: null,
    items: [],
  },
  isInterviewer: true,
  exerciseAttempt: {
    id: "att-1",
    token: "tok-1",
    status: "completed",
    codebaseStartedAt: null,
    answers: { "q-1": "1", "q-2": "0" },
    questions: [
      {
        dbId: "q-1",
        type: "multiple_choice",
        question: "Quale metodo attende tutte le promise?",
        options: ["Promise.all", "Promise.allSettled"],
        correctAnswer: 1,
        keywords: [],
      },
      {
        dbId: "q-2",
        type: "multiple_choice",
        question: "Quale codice indica Not Found?",
        options: ["200", "404"],
        correctAnswer: 1,
        keywords: [],
      },
    ],
    evaluation: null,
  },
  otherFeedbacks: [],
  ...overrides,
});

describe("SessionLiveMode", () => {
  it("renders selected multiple-choice option text, Corretta/Errata, and Termina la sessione", () => {
    render(<SessionLiveMode session={baseSession()} isInterviewer viewerId="user-1" />);

    expect(screen.getByText("Risposta: Promise.allSettled")).toBeInTheDocument();
    expect(screen.getByText("Corretta")).toBeInTheDocument();
    expect(screen.getByText("Risposta: 200")).toBeInTheDocument();
    expect(screen.getByText(/Risposte valutate 2\/2/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Completa la valutazione" })).toBeEnabled();
    expect(screen.getByText("Errata")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Termina la sessione" }),
    ).toBeInTheDocument();
  });

  it("hides the empty Note libere section for a read-only non-interviewer", () => {
    render(
      <SessionLiveMode
        session={baseSession({ myFeedback: null, isInterviewer: false })}
        isInterviewer={false}
        viewerId="user-owner"
      />,
    );

    expect(screen.queryByRole("button", { name: /Termina la sessione|Completa la valutazione/ })).not.toBeInTheDocument();
    expect(screen.queryByText("Note libere")).not.toBeInTheDocument();
    expect(
      screen.getByText("Stai vedendo la sessione in sola lettura."),
    ).toBeInTheDocument();
  });
});
