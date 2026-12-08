import {
  createPresetSchema,
  exerciseEditorSchema,
  questionSchemas,
} from "@/lib/schemas";
import { describe, expect, it } from "vitest";

describe("codebase question schema validation", () => {
  it("accepts a valid Git codebase question with optional independent timer and tags", () => {
    const parsed = questionSchemas.flexible.safeParse({
      type: "codebase",
      question: "Refactoring servizio ordini",
      repositoryUrl: "https://github.com/org/orders-starter.git",
      explanation: "Clona il repo e lancia pnpm test",
      keywords: ["TypeScript", "React"],
      timeLimit: 45,
    });
    expect(parsed.success).toBe(true);
  });

  it("accepts a valid ZIP codebase question", () => {
    const parsed = questionSchemas.flexible.safeParse({
      type: "codebase",
      question: "Debug API pagamenti",
      archiveUrl: "https://files.example/exercises/codebase/starter.zip",
      archiveName: "starter.zip",
      archiveSize: 2048,
      timeLimit: 60,
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects a codebase question with neither Git URL nor ZIP archive", () => {
    const parsed = questionSchemas.flexible.safeParse({
      type: "codebase",
      question: "Senza sorgente",
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects a codebase question with both Git URL and ZIP archive", () => {
    const parsed = questionSchemas.flexible.safeParse({
      type: "codebase",
      question: "Doppia sorgente",
      repositoryUrl: "https://github.com/org/repo.git",
      archiveUrl: "https://files.example/starter.zip",
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects unsafe Git URLs and out-of-range codebase timers", () => {
    expect(
      questionSchemas.flexible.safeParse({
        type: "codebase",
        question: "Bad URL",
        repositoryUrl: "javascript:alert(1)",
      }).success,
    ).toBe(false);

    expect(
      questionSchemas.flexible.safeParse({
        type: "codebase",
        question: "Timer too short",
        repositoryUrl: "https://github.com/org/repo.git",
        timeLimit: 5,
      }).success,
    ).toBe(false);

    expect(
      questionSchemas.flexible.safeParse({
        type: "codebase",
        question: "Timer too long",
        repositoryUrl: "https://github.com/org/repo.git",
        timeLimit: 300,
      }).success,
    ).toBe(false);
  });

  it("allows codebase-only exercises and enforces at most one codebase per exercise", () => {
    const single = exerciseEditorSchema.safeParse({
      title: "Solo codebase",
      timeLimit: null,
      questions: [
        {
          type: "codebase",
          question: "Starter repo",
          repositoryUrl: "https://github.com/org/repo.git",
        },
      ],
    });
    expect(single.success).toBe(true);

    const double = exerciseEditorSchema.safeParse({
      title: "Due codebase",
      timeLimit: null,
      questions: [
        {
          type: "codebase",
          question: "Repo 1",
          repositoryUrl: "https://github.com/org/repo1.git",
        },
        {
          type: "codebase",
          question: "Repo 2",
          repositoryUrl: "https://github.com/org/repo2.git",
        },
      ],
    });
    expect(double.success).toBe(false);
  });

  it("rejects codebase as an AI preset questionType", () => {
    const parsed = createPresetSchema.safeParse({
      name: "codebase-preset",
      label: "Codebase Preset",
      icon: "Code",
      questionType: "codebase",
      tags: ["React"],
      difficulty: 3,
    });
    expect(parsed.success).toBe(false);
  });
});
