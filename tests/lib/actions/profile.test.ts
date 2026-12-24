import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver({
    user: { findUnique: vi.fn() },
  }),
}));

import { requireUser } from "@/lib/auth-server";
import { getProfile } from "@/lib/data/profile";
import { db } from "@/lib/db";
import { delegatesOf } from "@/tests/mocks/memory-db";

/** What the mocked queries answer, and what they were asked */
const prisma = delegatesOf(db);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue({ id: "user-123" } as any);
});

describe("getProfile", () => {
  it("returns the authoritative user row formatted with ISO timestamps", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({
      id: "user-123",
      name: "Mario Rossi",
      firstName: "Mario",
      lastName: "Rossi",
      email: "mario.rossi@spindox.it",
      actor: "owner",
      jobTitle: "Engineer",
      department: "Tech",
      image: null,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      lastLoginAt: new Date("2026-02-01T10:30:00.000Z"),
    } as any);

    const result = await getProfile();

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: "user-123" },
      select: {
        id: true,
        name: true,
        firstName: true,
        lastName: true,
        email: true,
        actor: true,
        jobTitle: true,
        department: true,
        image: true,
        createdAt: true,
        lastLoginAt: true,
      },
    });
    expect(result).toEqual({
      user: {
        id: "user-123",
        name: "Mario Rossi",
        firstName: "Mario",
        lastName: "Rossi",
        email: "mario.rossi@spindox.it",
        actor: "owner",
        jobTitle: "Engineer",
        department: "Tech",
        image: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        lastLoginAt: "2026-02-01T10:30:00.000Z",
      },
    });
  });

  it("handles null lastLoginAt and missing row", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(null);

    await expect(getProfile()).resolves.toEqual({
      user: null,
      error: "Utente non trovato",
    });
  });

  it("returns an error instead of throwing when not signed in", async () => {
    vi.mocked(requireUser).mockRejectedValueOnce(new Error("UNAUTHENTICATED"));

    await expect(getProfile()).resolves.toEqual({
      user: null,
      error: "UNAUTHENTICATED",
    });
  });
});
