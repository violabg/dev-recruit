import { resolveMultipleChoiceAnswer } from "@/lib/utils/question-utils";
import { describe, expect, it } from "vitest";

const question = {
  options: ["Promise.allSettled", "Promise.all", "Promise.race"],
  correctAnswer: 0,
};

describe("resolveMultipleChoiceAnswer", () => {
  it("resolves a string option index and checks correctness", () => {
    expect(resolveMultipleChoiceAnswer(question, "0")).toEqual({
      index: 0,
      optionText: "Promise.allSettled",
      isCorrect: true,
    });
    expect(resolveMultipleChoiceAnswer(question, " 2 ")).toEqual({
      index: 2,
      optionText: "Promise.race",
      isCorrect: false,
    });
  });

  it("resolves a numeric option index", () => {
    expect(resolveMultipleChoiceAnswer(question, 1)).toEqual({
      index: 1,
      optionText: "Promise.all",
      isCorrect: false,
    });
  });

  it("returns null for invalid, out-of-range or absent answers", () => {
    expect(resolveMultipleChoiceAnswer(question, null)).toBeNull();
    expect(resolveMultipleChoiceAnswer(question, undefined)).toBeNull();
    expect(resolveMultipleChoiceAnswer(question, "")).toBeNull();
    expect(resolveMultipleChoiceAnswer(question, "abc")).toBeNull();
    expect(resolveMultipleChoiceAnswer(question, "3")).toBeNull();
    expect(resolveMultipleChoiceAnswer(question, -1)).toBeNull();
    expect(resolveMultipleChoiceAnswer({ options: [] }, "0")).toBeNull();
  });

  it("returns null isCorrect when correctAnswer is missing", () => {
    expect(
      resolveMultipleChoiceAnswer({ options: ["A", "B"] }, "1"),
    ).toEqual({
      index: 1,
      optionText: "B",
      isCorrect: null,
    });
  });
});
