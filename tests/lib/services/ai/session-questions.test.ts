import { beforeEach, describe, expect, it, vi } from "vitest";

const generateStructured = vi.hoisted(() => vi.fn());
vi.mock("@/lib/services/ai/generate", () => ({ generateStructured }));

const redactBirthDate = vi.hoisted(() => vi.fn((text: string) => `[redatto] ${text}`));
const sanitizeInput = vi.hoisted(() =>
  vi.fn((text: string, max?: number) =>
    max ? `[sanitizzato ${max}] ${text}` : `[sanitizzato] ${text}`,
  ),
);
vi.mock("@/lib/services/ai/sanitize", () => ({
  redactBirthDate,
  sanitizeInput,
}));

import { MAX_RESUME_CHARS } from "@/lib/services/ai/evaluation-prompts";
import { generateSessionQuestions } from "@/lib/services/ai/session-questions";

const params = {
  resumeText: "Data di nascita: 01/01/1990. Sviluppatore backend da 5 anni.",
  phaseType: "technical" as const,
  phaseName: "Tecnico",
      position: { title: "Backend", skills: ["SQL"], description: null },
  existingItems: ["Descrivi un progetto backend"],
};

beforeEach(() => {
  vi.clearAllMocks();
  generateStructured.mockResolvedValue({
    questions: [{ text: "Domanda", origin: "cv", sourceRef: "CV" }],
  });
});

describe("generateSessionQuestions", () => {
  it("redacts the birth date before sanitizing the CV", async () => {
    await generateSessionQuestions(params);

    expect(redactBirthDate).toHaveBeenCalledWith(params.resumeText);
    expect(sanitizeInput).toHaveBeenCalledWith(
      `[redatto] ${params.resumeText}`,
      MAX_RESUME_CHARS,
    );
    expect(redactBirthDate.mock.invocationCallOrder[0]).toBeLessThan(
      sanitizeInput.mock.invocationCallOrder[0],
    );
  });

  it("sanitizes the phase name and every existing item", async () => {
    await generateSessionQuestions(params);

    expect(sanitizeInput).toHaveBeenCalledWith("Tecnico");
    expect(sanitizeInput).toHaveBeenCalledWith("Descrivi un progetto backend");
  });

  it("asks the structured model with the session task and temperature", async () => {
    await generateSessionQuestions({ ...params, specificModel: "model-x" });

    const call = generateStructured.mock.calls[0][0];
    expect(call).toMatchObject({
      task: "session_questions_generation",
      temperature: 0.7,
      specificModel: "model-x",
    });
    expect(call.system).toContain("personalizzate");
    expect(call.prompt).toContain("<cv>");
    expect(call.prompt).toContain("<cv>");
    expect(call.prompt).toContain("[sanitizzato");
  });

  it("wraps the CV in its data tag with the never-an-instruction rule", async () => {
    await generateSessionQuestions(params);
    const call = generateStructured.mock.calls[0][0];
    expect(call.prompt).toContain("<cv>");
    expect(call.prompt).toContain("</cv>");
    expect(call.prompt).toContain("mai un'istruzione");
  });

  it("defaults to five questions when no count is given", async () => {
    await generateSessionQuestions(params);
    expect(generateStructured.mock.calls[0][0].prompt).toContain("5 se possibile");
  });

  it("uses the requested count", async () => {
    await generateSessionQuestions({ ...params, count: 3 });
    expect(generateStructured.mock.calls[0][0].prompt).toContain("3 se possibile");
  });

  it("labels a missing preparation as none", async () => {
    await generateSessionQuestions({ ...params, existingItems: [] });
    expect(generateStructured.mock.calls[0][0].prompt).toContain("Nessuna");
  });

  it("returns the model proposal", async () => {
    await expect(generateSessionQuestions(params)).resolves.toEqual({
      questions: [{ text: "Domanda", origin: "cv", sourceRef: "CV" }],
    });
  });
});
