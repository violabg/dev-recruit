import { beforeEach, describe, expect, it, vi } from "vitest";

const rewriteText = vi.hoisted(() => vi.fn());
vi.mock("@/lib/services/ai/rewrite", () => ({ rewriteText }));

import { rewriteTextAction } from "@/lib/actions/text-rewrite";
import { requireUser } from "@/lib/auth-server";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue({ id: "user-1" } as never);
  rewriteText.mockResolvedValue("Testo migliore.");
});

describe("rewriteTextAction", () => {
  it("returns the rewritten text", async () => {
    await expect(rewriteTextAction({ text: "testo" })).resolves.toEqual({
      success: true,
      text: "Testo migliore.",
    });
    expect(rewriteText).toHaveBeenCalledWith("testo");
  });

  it("refuses an empty text without calling the AI", async () => {
    const result = await rewriteTextAction({ text: "   " });

    expect(result).toEqual({
      success: false,
      error: "Scrivi o detta un testo da riscrivere",
    });
    expect(rewriteText).not.toHaveBeenCalled();
  });

  it("refuses a user who is not signed in", async () => {
    vi.mocked(requireUser).mockRejectedValue(new Error("UNAUTHENTICATED"));

    const result = await rewriteTextAction({ text: "testo" });

    expect(result.success).toBe(false);
    expect(rewriteText).not.toHaveBeenCalled();
  });
});
