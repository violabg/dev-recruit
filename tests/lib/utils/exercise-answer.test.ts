import { describe, expect, it } from "vitest";
import { answerToText, readableAnswers } from "@/lib/utils/exercise-answer";

describe("answerToText", () => {
  it("returns null for a missing answer", () => {
    expect(answerToText({ type: "open_question" }, undefined)).toBeNull();
    expect(answerToText({ type: "open_question" }, "")).toBeNull();
  });

  it("returns the index of a multiple choice answer as text", () => {
    expect(answerToText({ type: "multiple_choice" }, 2)).toBe("2");
  });

  it("reads the code of a code answer", () => {
    expect(answerToText({ type: "code_snippet" }, { code: "const a = 1;" })).toBe(
      "const a = 1;",
    );
    expect(answerToText({ type: "code_snippet" }, { code: "" })).toBeNull();
    expect(answerToText({ type: "code_snippet" }, "old string")).toBe(
      "old string",
    );
  });
});

describe("readableAnswers", () => {
  it("names the language of a code answer only, JavaScript when the question names none", () => {
    const code = (id: string, language: string | null) => ({ id, type: "code_snippet" as const, question: id, language });
    expect(
      readableAnswers(
        [code("py", "python"), code("none", null), { id: "open", type: "open_question", question: "open", language: "python" }],
        { py: { code: "x = 1" }, none: { code: "a" }, open: "Testo" },
      ).map(({ language }) => language),
    ).toEqual(["python", "javascript", undefined]);
  });

  it("keeps the answered questions, a choice in the option's words, never the codebase part", () => {
    const question = (id: string, type: "multiple_choice" | "open_question" | "codebase") => ({
      id,
      type,
      question: `Domanda ${id}`,
      options: ["200", "404"],
    });
    expect(
      readableAnswers(
        [question("mc", "multiple_choice"), question("open", "open_question"), question("empty", "open_question"), question("repo", "codebase")],
        { mc: 1, open: "Testo", repo: "fatto" },
      ),
    ).toEqual([
      { id: "mc", question: "Domanda mc", answer: "404" },
      { id: "open", question: "Domanda open", answer: "Testo" },
    ]);
    expect(readableAnswers([question("open", "open_question")], null)).toEqual([]);
  });
});
