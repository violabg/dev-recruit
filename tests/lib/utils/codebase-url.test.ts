import {
  formatArchiveSize,
  isSafeHttpUrl,
  isValidRepositoryUrl,
} from "@/lib/utils/codebase-url";
import {
  orderCodebaseQuestionsLast,
  splitExerciseQuestions,
} from "@/lib/utils/question-utils";
import { describe, expect, it } from "vitest";

describe("codebase URL helpers", () => {
  it("accepts valid HTTPS, HTTP, and SSH git repository URLs", () => {
    expect(isValidRepositoryUrl("https://github.com/org/starter.git")).toBe(
      true,
    );
    expect(isValidRepositoryUrl("http://gitlab.internal/team/app")).toBe(true);
    expect(isValidRepositoryUrl("git@github.com:org/starter.git")).toBe(true);
    expect(isValidRepositoryUrl("git@gitlab.com:group/sub/repo")).toBe(true);
  });

  it("rejects dangerous or malformed repository URLs", () => {
    expect(isValidRepositoryUrl("")).toBe(false);
    expect(isValidRepositoryUrl("javascript:alert(1)")).toBe(false);
    expect(isValidRepositoryUrl("data:text/html,hi")).toBe(false);
    expect(isValidRepositoryUrl("file:///etc/passwd")).toBe(false);
    expect(isValidRepositoryUrl("https://github.com/org/repo with space")).toBe(
      false,
    );
  });

  it("only allows http/https for clickable links", () => {
    expect(isSafeHttpUrl("https://github.com/org/repo")).toBe(true);
    expect(isSafeHttpUrl("git@github.com:org/repo.git")).toBe(false);
    expect(isSafeHttpUrl("javascript:void(0)")).toBe(false);
  });

  it("formats archive sizes cleanly", () => {
    expect(formatArchiveSize(undefined)).toBeNull();
    expect(formatArchiveSize(0)).toBeNull();
    expect(formatArchiveSize(512)).toBe("1 KB");
    expect(formatArchiveSize(420 * 1024)).toBe("420 KB");
    expect(formatArchiveSize(2.5 * 1024 * 1024)).toBe("2.5 MB");
  });
});

describe("codebase question splitting and ordering", () => {
  const mixed = [
    { type: "codebase" as const, id: "cb" },
    { type: "open_question" as const, id: "q1" },
    { type: "multiple_choice" as const, id: "q2" },
  ];

  it("splits regular questions from the codebase question", () => {
    const { regularQuestions, codebaseQuestion } =
      splitExerciseQuestions(mixed);
    expect(regularQuestions.map((q) => q.id)).toEqual(["q1", "q2"]);
    expect(codebaseQuestion?.id).toBe("cb");
  });

  it("orders codebase questions last while preserving regular order", () => {
    const ordered = orderCodebaseQuestionsLast(mixed);
    expect(ordered.map((q) => q.id)).toEqual(["q1", "q2", "cb"]);
  });
});
