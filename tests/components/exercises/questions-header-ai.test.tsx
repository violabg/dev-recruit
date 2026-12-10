import { QuestionsHeader } from "@/components/exercises/questions-header";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

function renderHeader(onGenerateQuestion = vi.fn()) {
  render(
    <QuestionsHeader
      fieldsLength={0}
      hasCodebase={false}
      questionTypeFilter="all"
      setQuestionTypeFilter={vi.fn()}
      expandAllQuestions={vi.fn()}
      collapseAllQuestions={vi.fn()}
      allExpanded={false}
      onAddQuestion={vi.fn()}
      onGenerateQuestion={onGenerateQuestion}
    />,
  );
  return onGenerateQuestion;
}

describe("QuestionsHeader · Genera domanda con AI", () => {
  it("offers the four generable types, not Codebase", async () => {
    renderHeader();
    fireEvent.click(screen.getByRole("button", { name: /Genera domanda con AI/ }));

    const items = await screen.findAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "Scelta multipla",
      "Aperta",
      "Codice",
      "Scenario",
    ]);
  });

  it("asks to generate the chosen type", async () => {
    const onGenerateQuestion = renderHeader();
    fireEvent.click(screen.getByRole("button", { name: /Genera domanda con AI/ }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Codice" }));

    expect(onGenerateQuestion).toHaveBeenCalledWith("code_snippet");
  });
});

describe("QuestionsHeader · espandi/comprimi", () => {
  function renderToggle(allExpanded: boolean) {
    const expandAllQuestions = vi.fn();
    const collapseAllQuestions = vi.fn();
    render(
      <QuestionsHeader
        fieldsLength={2}
        hasCodebase={false}
        questionTypeFilter="all"
        setQuestionTypeFilter={vi.fn()}
        expandAllQuestions={expandAllQuestions}
        collapseAllQuestions={collapseAllQuestions}
        allExpanded={allExpanded}
        onAddQuestion={vi.fn()}
      />,
    );
    return { expandAllQuestions, collapseAllQuestions };
  }

  it("expands everything while some question is closed", () => {
    const { expandAllQuestions } = renderToggle(false);
    const toggle = screen.getByRole("button", { name: "Espandi tutto" });
    fireEvent.click(toggle);
    expect(expandAllQuestions).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Comprimi tutto" })).toBeNull();
  });

  it("collapses everything once every question is open", () => {
    const { collapseAllQuestions } = renderToggle(true);
    const toggle = screen.getByRole("button", { name: "Comprimi tutto" });
    fireEvent.click(toggle);
    expect(collapseAllQuestions).toHaveBeenCalled();
  });
});
