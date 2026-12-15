import { beforeEach, describe, expect, it, vi } from "vitest";

const generateStructured = vi.hoisted(() => vi.fn());
vi.mock("@/lib/services/ai/generate", () => ({ generateStructured }));

import { MAX_REWRITE_CHARS, rewriteText } from "@/lib/services/ai/rewrite";

beforeEach(() => {
  vi.clearAllMocks();
  generateStructured.mockResolvedValue({ text: "Testo riscritto." });
});

describe("rewriteText", () => {
  it("returns the rewritten text", async () => {
    await expect(rewriteText("ehm testo dettato")).resolves.toBe(
      "Testo riscritto.",
    );
  });

  it("passes the text inside a delimited block, on the rewrite task", async () => {
    await rewriteText("  il candidato non mi ha convinto  ");

    const call = generateStructured.mock.calls[0][0];
    expect(call.task).toBe("text_rewrite");
    expect(call.prompt).toContain(
      "<testo>\nil candidato non mi ha convinto\n</testo>",
    );
    expect(call.system).toContain("Non devi mai");
  });

  it("caps the text at the longest note field", async () => {
    await rewriteText("a".repeat(MAX_REWRITE_CHARS + 50));

    const { prompt } = generateStructured.mock.calls[0][0];
    expect(prompt).toContain("a".repeat(MAX_REWRITE_CHARS));
    expect(prompt).not.toContain("a".repeat(MAX_REWRITE_CHARS + 1));
  });
});
