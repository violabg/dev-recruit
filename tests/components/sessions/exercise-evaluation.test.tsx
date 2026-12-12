import { ExerciseEvaluation } from "@/components/sessions/exercise-evaluation";
import {
  completeExerciseAttemptEvaluationAction,
  evaluateExerciseAttemptAnswerAction,
} from "@/lib/actions/evaluations";
import { exerciseAttemptEvaluationInputSchema } from "@/lib/schemas/evaluation";
import { createAgent } from "@ui-sdk/core/agent";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/actions/evaluations", () => ({
  completeExerciseAttemptEvaluationAction: vi.fn(async () => ({
    success: true,
  })),
  evaluateExerciseAttemptAnswerAction: vi.fn(async () => ({
    success: true,
    evaluation: {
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
  evaluation: null,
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
  it("uses the same SDK scale for manual and AI scores and submits a valid payload", async () => {
    render(<ExerciseEvaluation attempt={attempt} editable />);
    const agent = createAgent();
    const [automatic, open, code] = screen.getAllByRole("radiogroup");
    expect(screen.getAllByRole("radiogroup")).toHaveLength(3);
    const complete = screen.getByRole("button", {
      name: "Completa la valutazione",
    });
    expect(complete).toBeDisabled();
    fireEvent.click(within(automatic).getByRole("radio", { name: "2" }));
    expect(within(automatic).getByRole("radio", { name: "10" })).toBeChecked();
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
    fireEvent.keyDown(within(open).getByRole("radio", { name: "6" }), {
      key: "ArrowRight",
    });
    expect(within(open).getByRole("radio", { name: "7" })).toBeChecked();
    const result = await agent.act({
      steps: [
        { ref: "Punti domanda 3: Ordina", action: "setValue", args: ["0"] },
      ],
    });
    expect(result.error).toBeUndefined();
    expect(within(code).getByRole("radio", { name: "0" })).toBeChecked();
    fireEvent.click(complete);
    await waitFor(() =>
      expect(completeExerciseAttemptEvaluationAction).toHaveBeenCalledOnce(),
    );
    const { questionEvaluations } = exerciseAttemptEvaluationInputSchema.parse(
      vi.mocked(completeExerciseAttemptEvaluationAction).mock.calls[0][0],
    );
    expect(questionEvaluations).toEqual({
      mc: expect.objectContaining({ score: 10 }),
      open: expect.objectContaining({ score: 7, strengths: ["Sintesi"] }),
      code: expect.objectContaining({ score: 0 }),
    });
  });
});

it("renders persisted scores as read-only for people and agents", async () => {
  render(
    <ExerciseEvaluation
      editable
      attempt={{
        ...attempt,
        evaluation: {
          exerciseScore: 80,
          evaluation: "Completata",
          answerEvaluations: {
            open: { score: 8, strengths: [], weaknesses: [] },
          },
        },
      }}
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
      name: /Valuta con AI|Completa la valutazione/,
    }),
  ).not.toBeInTheDocument();
});
