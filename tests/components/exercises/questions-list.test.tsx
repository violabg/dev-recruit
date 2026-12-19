import { QuestionsList } from "@/components/exercises/questions-list";
import type { EditExerciseFormData } from "@/hooks/use-edit-exercise-form";
import { useQuestionManagement } from "@/hooks/use-question-management";
import { fireEvent, render, screen } from "@testing-library/react";
import { FormProvider, useFieldArray, useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/actions/questions", () => ({
  deleteQuestionFromExerciseAction: vi.fn(),
  toggleQuestionFavoriteAction: vi.fn(),
}));

const question = (dbId: string) => ({
  dbId,
  type: "open_question" as const,
  question: `Domanda ${dbId}`,
  keywords: [],
});

function Harness({ ids }: { ids: string[] }) {
  const form = useForm<EditExerciseFormData>({
    defaultValues: { title: "Esercizio", questions: ids.map(question) },
  });
  const { fields } = useFieldArray({ control: form.control, name: "questions" });
  const { expandedQuestions, toggleQuestionExpansion } = useQuestionManagement({
    fields,
  });
  return (
    <FormProvider {...form}>
      <QuestionsList
        filteredQuestions={fields}
        fields={fields}
        expandedQuestions={expandedQuestions}
        questionTypeFilter="all"
        form={form}
        onToggleExpansion={toggleQuestionExpansion}
        onRegenerate={() => {}}
        onRemove={() => {}}
        aiLoading={false}
        hasQuestionChanges={() => false}
      />
    </FormProvider>
  );
}

describe("QuestionsList", () => {
  // A random id here breaks hydration: the server and the browser would differ
  it("takes the DOM ids of a saved question from its database id", () => {
    render(<Harness ids={["q1", "q2"]} />);

    const ids = screen
      .getAllByRole("button", { name: /^Comprimi domanda/ })
      .map((button) => button.id);

    expect(ids).toEqual([
      expect.stringMatching(/-trigger-q1$/),
      expect.stringMatching(/-trigger-q2$/),
    ]);
  });

  it("collapses and expands one question, also when one is listed twice", () => {
    render(<Harness ids={["q1", "q1"]} />);

    fireEvent.click(screen.getByRole("button", { name: "Comprimi domanda 2" }));
    expect(screen.getByRole("button", { name: "Comprimi domanda 1" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Espandi domanda 2" }));
    expect(screen.getByRole("button", { name: "Comprimi domanda 2" })).toBeTruthy();
  });
});
