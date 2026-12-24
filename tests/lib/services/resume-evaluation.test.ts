import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  candidate: { findUnique: vi.fn() },
  position: { findUnique: vi.fn() },
  application: { findUnique: vi.fn() },
  evaluation: { findFirst: vi.fn(), create: vi.fn() },
}));
vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver(prismaMock),
}));

vi.mock("@/lib/services/ai/evaluation-prompts", () => ({
  RESUME_EVALUATION_SYSTEM_PROMPT: "system",
  buildResumeEvaluationPrompt: vi.fn(() => "prompt"),
}));

const fetchMock = vi.hoisted(() => vi.fn());
const extractText = vi.hoisted(() => vi.fn());
vi.mock("unpdf", () => ({
  getDocumentProxy: vi.fn(async () => ({})),
  extractText,
}));

const logger = vi.hoisted(() => ({ aiLogger: { error: vi.fn() } }));
vi.mock("@/lib/services/logger", () => logger);

vi.mock("@/lib/services/r2-storage", () => ({
  resumePublicUrl: vi.fn((value: string) => `https://r2.example.com/${value}`),
}));

import {
  extractResumeText,
  prepareResumeEvaluation,
  ResumeEvaluationError,
  saveResumeEvaluation,
} from "@/lib/services/resume-evaluation";

const candidate = {
  id: "cand-1",
  firstName: "Elena",
  lastName: "Ricci",
  resumeUrl: "cand-1/cv.pdf",
};

const position = {
  id: "pos-1",
  title: "Backend",
  description: null,
  experienceLevel: "senior",
  skills: [],
  softSkills: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockResolvedValue({
    ok: true,
    arrayBuffer: async () => new ArrayBuffer(4),
  });
  extractText.mockResolvedValue({ text: "x".repeat(120) });
  prismaMock.candidate.findUnique.mockResolvedValue(candidate);
  prismaMock.position.findUnique.mockResolvedValue(position);
  prismaMock.application.findUnique.mockResolvedValue({ id: "app-1" });
  prismaMock.evaluation.findFirst.mockResolvedValue(null);
});

describe("extractResumeText", () => {
  it("returns the text of the pdf", async () => {
    await expect(extractResumeText("https://r2.example.com/cv.pdf")).resolves.toBe(
      "x".repeat(120),
    );
    expect(fetchMock).toHaveBeenCalledWith("https://r2.example.com/cv.pdf");
  });

  it("throws an Italian error on a failed download", async () => {
    fetchMock.mockResolvedValue({ ok: false, statusText: "Not Found" });
    await expect(extractResumeText("https://r2.example.com/cv.pdf")).rejects.toThrow(
      "Impossibile leggere il curriculum",
    );
  });
});

describe("prepareResumeEvaluation", () => {
  it("refuses an unknown candidate", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue(null);
    await expect(prepareResumeEvaluation("cand-1", "pos-1")).rejects.toMatchObject({
      message: "Candidato non trovato",
      status: 404,
    });
  });

  it("refuses a candidate without a resume", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue({
      ...candidate,
      resumeUrl: null,
    });
    await expect(
      prepareResumeEvaluation("cand-1", "pos-1"),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("refuses an unknown position", async () => {
    prismaMock.position.findUnique.mockResolvedValue(null);
    await expect(prepareResumeEvaluation("cand-1", "pos-1")).rejects.toMatchObject({
      message: "Posizione non trovata",
      status: 404,
    });
  });

  it("refuses a candidate not applied to the position", async () => {
    prismaMock.application.findUnique.mockResolvedValue(null);
    await expect(prepareResumeEvaluation("cand-1", "pos-1")).rejects.toMatchObject({
      message: "Questa persona non ha una candidatura per la posizione",
      status: 404,
    });
  });

  it("refuses a second evaluation of the same pair", async () => {
    prismaMock.evaluation.findFirst.mockResolvedValue({ id: "eval-1" });
    await expect(prepareResumeEvaluation("cand-1", "pos-1")).rejects.toMatchObject({
      message: "Esiste già una valutazione per questo candidato e questa posizione",
      status: 409,
    });
  });

  it("refuses a resume that is not readable", async () => {
    fetchMock.mockResolvedValue({ ok: false, statusText: "Forbidden" });
    await expect(prepareResumeEvaluation("cand-1", "pos-1")).rejects.toMatchObject({
      message:
        "Il curriculum non è raggiungibile: carica di nuovo il file dal profilo del candidato.",
      status: 400,
    });
  });

  it("refuses a resume without enough text", async () => {
    extractText.mockResolvedValue({ text: "corto" });
    await expect(prepareResumeEvaluation("cand-1", "pos-1")).rejects.toMatchObject({
      status: 400,
    });
  });

  it("returns the application, the title and the prompt", async () => {
    await expect(prepareResumeEvaluation("cand-1", "pos-1")).resolves.toEqual({
      applicationId: "app-1",
      promptVersion: expect.stringMatching(/^cv-v1:/),
      title: "Backend",
      systemPrompt: "system",
      prompt: "prompt",
    });
  });

  it("is a ResumeEvaluationError", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue(null);
    await expect(prepareResumeEvaluation("cand-1", "pos-1")).rejects.toBeInstanceOf(
      ResumeEvaluationError,
    );
  });
});

describe("saveResumeEvaluation", () => {
  const evaluationResult = {
    evaluation: "Valutazione",
    strengths: ["Forza"],
    weaknesses: ["Debolezza"],
    recommendation: "Avanti",
    fitScore: 75,
  };

  it("stores the CV summary without touching the stage", async () => {
    prismaMock.evaluation.create.mockResolvedValue({ id: "eval-1" });

    const result = await saveResumeEvaluation({
      candidateId: "cand-1",
      positionId: "pos-1",
      title: "Backend",
      promptVersion: "cv-v1:test",
      result: evaluationResult,
      userId: "user-1",
    });

    expect(result).toEqual({ id: "eval-1" });
    expect(prismaMock.evaluation.create).toHaveBeenCalledWith({
      data: {
        title: "Backend",
        promptVersion: "cv-v1:test",
        candidateId: "cand-1",
        positionId: "pos-1",
        evaluation: "Valutazione",
        strengths: ["Forza"],
        weaknesses: ["Debolezza"],
        recommendation: "Avanti",
        fitScore: 8,
        createdBy: "user-1",
      },
      select: { id: true },
    });
  });
});
