import { ExerciseEvaluation } from "@/components/sessions/exercise-evaluation";
import {
  evaluateExerciseAttemptAnswerAction,
  saveExerciseScoresAction,
} from "@/lib/actions/evaluations";
import { createAgent } from "@ui-sdk/core/agent";
import { settle } from "@ui-sdk/core/testing";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/actions/evaluations", () => ({
  saveExerciseScoresAction: vi.fn(async () => ({ success: true })),
  evaluateExerciseAttemptAnswerAction: vi.fn(async () => ({
    success: true,
    proposal: {
      score: 6,
      strengths: ["Sintesi"],
      weaknesses: [],
      evaluation: "Chiara",
    },
  })),
}));

const attempt = {
  id: "attempt",
  status: "completed",
  codebaseStartedAt: null,
  questions: [
    {
      dbId: "mc",
      type: "multiple_choice" as const,
      question: "HTTP?",
      options: ["200", "404"],
      correctAnswer: 0,
      keywords: [],
    },
    {
      dbId: "open",
      type: "open_question" as const,
      question: "Spiega",
      keywords: [],
    },
    {
      dbId: "code",
      type: "code_snippet" as const,
      question: "Ordina",
      keywords: [],
    },
    {
      dbId: "empty",
      type: "open_question" as const,
      question: "Assente",
      keywords: [],
    },
  ],
  answers: { mc: "0", open: "Testo", code: { code: "sort()" } },
};

describe("ExerciseEvaluation", () => {
  it("uses the same SDK scale for manual and AI scores and saves them by itself", async () => {
    render(<ExerciseEvaluation sessionId="s1" attempt={attempt} ownScores={null} ownProposals={null} editable />);
    const agent = createAgent();
    const [automatic, open, code] = screen.getAllByRole("radiogroup");
    expect(screen.getAllByRole("radiogroup")).toHaveLength(3);
    fireEvent.click(within(automatic).getByRole("radio", { name: "2" }));
    await waitFor(() =>
      expect(within(automatic).getByRole("radio", { name: "10" })).toBeChecked(),
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Valuta con AI · domanda 2/ }),
    );
    await waitFor(() =>
      expect(within(open).getByRole("radio", { name: "6" })).toBeChecked(),
    );
    expect(evaluateExerciseAttemptAnswerAction).toHaveBeenCalledWith(
      "attempt",
      "open",
    );
    // The group takes the AI score a moment after it renders it: settle, then press the key on the focused radio
    const six = within(open).getByRole("radio", { name: "6" });
    await act(async () => {
      six.focus();
      await settle();
    });
    fireEvent.keyDown(six, { key: "ArrowRight" });
    await waitFor(() =>
      expect(within(open).getByRole("radio", { name: "7" })).toBeChecked(),
    );
    const result = await agent.act({
      steps: [
        { ref: "Punti domanda 3: Ordina", action: "setValue", args: ["0"] },
      ],
    });
    expect(result.error).toBeUndefined();
    await waitFor(() =>
      expect(within(code).getByRole("radio", { name: "0" })).toBeChecked(),
    );
    await waitFor(
      () =>
        expect(saveExerciseScoresAction).toHaveBeenLastCalledWith({
          sessionId: "s1",
          scores: {
            mc: { score: 10 },
            open: { score: 7 },
            code: { score: 0 },
          },
        }),
      { timeout: 2000 },
    );
  });
});

it("renders the own points as read-only once the own feedback is sent", async () => {
  render(
    <ExerciseEvaluation
      sessionId="s1"
      ownScores={{ open: { score: 8 } }} ownProposals={null}
      editable={false}
      attempt={attempt}
    />,
  );
  const open = screen.getByRole("radiogroup", {
    name: "Punti domanda 2: Spiega",
  });
  expect(within(open).getByRole("radio", { name: "8" })).toBeChecked();
  await createAgent().act({
    steps: [
      { ref: "Punti domanda 2: Spiega", action: "setValue", args: ["1"] },
    ],
  });
  expect(within(open).getByRole("radio", { name: "8" })).toBeChecked();
  expect(
    screen.queryByRole("button", {
      name: /Valuta con AI/,
    }),
  ).not.toBeInTheDocument();
});

it("starts from the own saved points and saves a change by itself", async () => {
  render(
    <ExerciseEvaluation
      sessionId="s1"
      editable
      ownScores={{ open: { score: 4 } }}
      ownProposals={null}
      attempt={attempt}
    />,
  );
  const open = screen.getByRole("radiogroup", { name: "Punti domanda 2: Spiega" });
  expect(within(open).getByRole("radio", { name: "4" })).toBeChecked();
  fireEvent.click(within(open).getByRole("radio", { name: "9" }));
  await waitFor(
    () =>
    expect(saveExerciseScoresAction).toHaveBeenCalledWith({
      sessionId: "s1",
      scores: {
        mc: { score: 10 },
        open: { score: 9 },
      },
    }),
    { timeout: 2000 },
  );
});

it("scores every open answer with one click, keeps the given points and goes on after a failure", async () => {
  vi.mocked(evaluateExerciseAttemptAnswerAction).mockClear();
  vi.mocked(evaluateExerciseAttemptAnswerAction).mockResolvedValueOnce({
    success: false,
    error: "L'AI non risponde",
  });
  render(
    <ExerciseEvaluation sessionId="s1" attempt={attempt} ownScores={null} ownProposals={null} editable />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Valuta tutte con AI" }));
  await waitFor(() => expect(screen.getByText("Chiara")).toBeInTheDocument());
  expect(vi.mocked(evaluateExerciseAttemptAnswerAction).mock.calls).toEqual([
    ["attempt", "open"],
    ["attempt", "code"],
  ]);
  expect(screen.getByRole("alert")).toHaveTextContent("L'AI non risponde");
  const code = screen.getByRole("radiogroup", { name: "Punti domanda 3: Ordina" });
  expect(within(code).getByRole("radio", { name: "6" })).toBeChecked();
});

it("shows how far the AI is, one step per answer, and the code answers as code", async () => {
  const pending: (() => void)[] = [];
  vi.mocked(evaluateExerciseAttemptAnswerAction).mockImplementation(
    () =>
      new Promise((resolve) =>
        pending.push(() =>
          resolve({
            success: true,
            proposal: { score: 6, strengths: [], weaknesses: [], evaluation: "" },
          }),
        ),
      ),
  );
  render(
    <ExerciseEvaluation sessionId="s1" attempt={attempt} ownScores={null} ownProposals={null} editable />,
  );
  expect(document.querySelector("[data-slot=code-block]")).toHaveTextContent("sort()");
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Valuta tutte con AI" }));
  const bar = await screen.findByRole("progressbar");
  expect(bar).toHaveAttribute("aria-valuenow", "0");
  expect(screen.getByText(/risposta 1 di 2/)).toBeInTheDocument();
  await waitFor(() => expect(pending).toHaveLength(1));
  pending[0]();
  await waitFor(() => expect(bar).toHaveAttribute("aria-valuenow", "50"));
  expect(screen.getByText(/risposta 2 di 2/)).toBeInTheDocument();
  await waitFor(() => expect(pending).toHaveLength(2));
  pending[1]();
  await waitFor(() => expect(bar).not.toBeInTheDocument());
});

it("shows the proposal beside the points that differ from it", () => {
  render(
    <ExerciseEvaluation
      sessionId="s1"
      attempt={attempt}
      editable
      ownScores={{ open: { score: 8 }, code: { score: 3 } }}
      ownProposals={{ open: { score: 6, evaluation: "Manca un caso", strengths: [], weaknesses: ["Breve"] } }}
    />,
  );
  expect(screen.getByText(/l'AI proponeva 6/)).toHaveTextContent("8/10");
  expect(screen.getByText("Breve")).toBeInTheDocument();
  // Nothing left without points
  expect(screen.queryByRole("button", { name: "Valuta tutte con AI" })).not.toBeInTheDocument();
});
