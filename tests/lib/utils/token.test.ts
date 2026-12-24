/**
 * Tests for Token Utilities
 */

import { generateExerciseAttemptToken } from "@/lib/utils/token";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { delegatesOf } from "@/tests/mocks/memory-db";

// The prisma mock is already configured in setup.ts
// We need to import the mocked version
vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver({
    exerciseAttempt: {
      findUnique: vi.fn(),
    },
  }),
}));

describe("generateExerciseAttemptToken", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    // Reset the mock implementation
    const prisma = delegatesOf((await import("@/lib/db")).db);
    vi.mocked(prisma.exerciseAttempt.findUnique).mockResolvedValue(null);
  });

  it("should generate a token string", async () => {
    const token = await generateExerciseAttemptToken();

    expect(typeof token).toBe("string");
    expect(token.length).toBeGreaterThan(0);
  });

  it("should generate token without hyphens", async () => {
    const token = await generateExerciseAttemptToken();

    expect(token).not.toContain("-");
  });

  it("should generate 32-character token (UUID without hyphens)", async () => {
    const token = await generateExerciseAttemptToken();

    // UUID is 36 chars with hyphens (8-4-4-4-12), 32 without
    expect(token.length).toBe(32);
  });

  it("should generate unique tokens", async () => {
    const tokens = new Set<string>();

    for (let i = 0; i < 100; i++) {
      const token = await generateExerciseAttemptToken();
      tokens.add(token);
    }

    // All 100 tokens should be unique
    expect(tokens.size).toBe(100);
  });

  it("should check database for existing token", async () => {
    const prisma = delegatesOf((await import("@/lib/db")).db);

    await generateExerciseAttemptToken();

    expect(prisma.exerciseAttempt.findUnique).toHaveBeenCalled();
    expect(prisma.exerciseAttempt.findUnique).toHaveBeenCalledWith({
      where: { token: expect.any(String) },
      select: { id: true },
    });
  });

  it("should retry if token already exists", async () => {
    const prisma = delegatesOf((await import("@/lib/db")).db);

    // First call returns existing, second returns null
    vi.mocked(prisma.exerciseAttempt.findUnique)
      .mockResolvedValueOnce({ id: "existing-1" } as never)
      .mockResolvedValueOnce({ id: "existing-2" } as never)
      .mockResolvedValueOnce(null);

    const token = await generateExerciseAttemptToken();

    expect(token).toBeDefined();
    expect(prisma.exerciseAttempt.findUnique).toHaveBeenCalledTimes(3);
  });

  it("should only contain hexadecimal characters", async () => {
    const token = await generateExerciseAttemptToken();

    // UUID only contains hex chars (0-9, a-f)
    expect(token).toMatch(/^[0-9a-f]+$/);
  });
});
