import { beforeEach, describe, expect, it, vi } from "vitest";

const services = vi.hoisted(() => ({
  createPosition: vi.fn(),
  publishPositionDraft: vi.fn(),
  saveQuiz: vi.fn(),
}));
vi.mock("@/lib/services/positions", () => ({
  createPosition: services.createPosition,
  publishPositionDraft: services.publishPositionDraft,
}));
vi.mock("@/lib/services/quizzes", () => ({ saveQuiz: services.saveQuiz }));

const data = vi.hoisted(() => ({
  getPositionById: vi.fn(),
  getPositionFieldOptions: vi.fn(),
}));
vi.mock("@/lib/data/positions", () => ({
  getPositionById: data.getPositionById,
}));
vi.mock("@/lib/data/reference-data", () => ({
  getPositionFieldOptions: data.getPositionFieldOptions,
}));

import { UserError } from "@/lib/services/user-error";
import {
  createPositionDraftTool,
  draftTools,
  openPositionFormTool,
  openQuizFormTool,
  publishDraftTool,
  saveQuizDraftTool,
  saveQuizTool,
  writeTools,
} from "@/lib/mcp/tools/drafts";

const actor = { userId: "user-1" } as never;

const position = {
  id: "pos-1",
  title: "Backend",
  description: null,
  experienceLevel: "senior",
  skills: ["Node.js"],
  softSkills: ["Comunicazione"],
  contractType: null,
  status: "draft",
};

const quizInput = {
  positionId: "pos-1",
  title: "Test backend",
  timeLimit: 30,
  questions: [
    {
      type: "open_question" as const,
      question: "Spiega il problema N+1",
      sampleAnswer: "Una query per riga",
      keywords: [],
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  data.getPositionById.mockResolvedValue(position);
});

describe("draft registry", () => {
  it("exposes the draft tools and the single confirmed write", () => {
    expect(draftTools.map((tool) => tool.name)).toEqual([
      "open_position_form",
      "create_position_draft",
      "open_quiz_form",
      "save_quiz_draft",
      "save_quiz",
    ]);
    expect(writeTools.map((tool) => tool.name)).toEqual(["publish_draft"]);
    expect(publishDraftTool.appOnly).toBe(true);
    expect(saveQuizTool.appOnly).toBe(true);
  });
});

describe("create_position_draft", () => {
  it("creates a draft and points to the position", async () => {
    services.createPosition.mockResolvedValue({ positionId: "pos-1" });

    const result = await createPositionDraftTool.handler(actor, {
      title: "Backend",
      experienceLevel: "senior",
      skills: ["Node.js"],
      softSkills: ["Comunicazione"],
      contractType: "Tempo indeterminato",
      description: "Ruolo backend",
    });

    expect(services.createPosition).toHaveBeenCalledWith(
      actor,
      expect.objectContaining({ title: "Backend" }),
    );
    expect(result.text).toContain("Bozza di posizione creata: Backend");
    expect(result.text).toContain("/dashboard/positions/pos-1");
    expect(result.invalidate).toEqual([{ kind: "position", positionId: "pos-1" }]);
  });
});

describe("open_position_form", () => {
  it("opens the prefilled position form", async () => {
    data.getPositionFieldOptions.mockResolvedValue({
      allSkills: [],
      allSoftSkills: [],
      experienceLevels: ["senior"],
      contractTypes: ["Tempo indeterminato"],
    });

    const result = await openPositionFormTool.handler(actor, { title: "Backend" });

    expect(result.text).toContain("Non è stato creato nulla");
    expect(result.structured).toHaveProperty("widget");
  });
});

describe("open_quiz_form", () => {
  it("refuses an unknown position", async () => {
    data.getPositionById.mockResolvedValue(null);
    await expect(
      openQuizFormTool.handler(actor, { positionId: "missing" }),
    ).rejects.toThrow("Posizione non trovata");
  });

  it("opens the prefilled quiz parameters", async () => {
    const result = await openQuizFormTool.handler(actor, {
      positionId: "pos-1",
    });
    expect(result.text).toContain("Parametri del test per Backend");
    expect(result.structured).toHaveProperty("widget");
  });
});

describe("save_quiz_draft", () => {
  it("refuses an unknown position", async () => {
    data.getPositionById.mockResolvedValue(null);
    await expect(saveQuizDraftTool.handler(actor, quizInput)).rejects.toThrow(
      "Posizione non trovata",
    );
  });

  it("shows the preview without saving", async () => {
    const result = await saveQuizDraftTool.handler(actor, quizInput);
    expect(result.text).toContain("Anteprima test (non salvato): Test backend");
    expect(services.saveQuiz).not.toHaveBeenCalled();
  });
});

describe("save_quiz", () => {
  it("saves the test and invalidates the quiz", async () => {
    services.saveQuiz.mockResolvedValue({ quizId: "quiz-1", positionId: "pos-1" });

    const result = await saveQuizTool.handler(actor, quizInput);

    expect(result.text).toContain("Test salvato: Test backend");
    expect(result.invalidate).toEqual([
      { kind: "quiz", quizId: "quiz-1", positionId: "pos-1" },
    ]);
    expect(result.auditSummary).toContain("quiz=quiz-1");
  });
});

describe("publish_draft", () => {
  it("refuses a draft kind that no longer exists", async () => {
    await expect(
      publishDraftTool.handler(actor, { kind: "kit", id: "x" }),
    ).rejects.toThrow(UserError);
    expect(services.publishPositionDraft).not.toHaveBeenCalled();
  });

  it("publishes a position draft", async () => {
    services.publishPositionDraft.mockResolvedValue({ positionId: "pos-1" });
    data.getPositionById.mockResolvedValue({ ...position, status: "open" });

    const result = await publishDraftTool.handler(actor, {
      kind: "position",
      id: "pos-1",
    });

    expect(result.text).toContain("Posizione pubblicata: Backend");
    expect(result.invalidate).toEqual([{ kind: "position", positionId: "pos-1" }]);
    expect(result.auditSummary).toBe("position=pos-1 published");
  });
});
