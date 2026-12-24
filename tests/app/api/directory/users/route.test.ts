import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/services/microsoft-directory", () => ({
  isMicrosoftDirectoryConfigured: vi.fn(),
  searchDirectoryEmployees: vi.fn(),
}));

import { GET } from "@/app/api/directory/users/route";
import { getCurrentUser } from "@/lib/auth-server";
import { db } from "@/lib/db";
import { delegatesOf } from "@/tests/mocks/memory-db";
import {
  isMicrosoftDirectoryConfigured,
  searchDirectoryEmployees,
} from "@/lib/services/microsoft-directory";

/** What the mocked queries answer, and what they were asked */
const prisma = delegatesOf(db);

const OID_A = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";
const OID_B = "b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e";

function request(query?: string) {
  const url = query
    ? `http://localhost:3000/api/directory/users?q=${encodeURIComponent(query)}`
    : "http://localhost:3000/api/directory/users";
  return new NextRequest(url);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(isMicrosoftDirectoryConfigured).mockReturnValue(true);
});

describe("GET /api/directory/users", () => {
  it("returns 401 when unauthenticated", async () => {
    vi.mocked(getCurrentUser).mockResolvedValueOnce(null);

    const response = await GET(request("mario"));

    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(searchDirectoryEmployees).not.toHaveBeenCalled();
  });

  it("returns 403 for an interviewer", async () => {
    vi.mocked(getCurrentUser).mockResolvedValueOnce({
      id: "u-1",
      actor: "interviewer",
    } as any);

    const response = await GET(request("mario"));

    expect(response.status).toBe(403);
    expect(searchDirectoryEmployees).not.toHaveBeenCalled();
  });

  it("returns an empty list for short queries without calling Graph", async () => {
    vi.mocked(getCurrentUser).mockResolvedValueOnce({
      id: "u-1",
      actor: "owner",
    } as any);

    const response = await GET(request("m"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ users: [] });
    expect(searchDirectoryEmployees).not.toHaveBeenCalled();
  });

  it("returns 503 when Microsoft directory is not configured", async () => {
    vi.mocked(getCurrentUser).mockResolvedValueOnce({
      id: "u-1",
      actor: "admin",
    } as any);
    vi.mocked(isMicrosoftDirectoryConfigured).mockReturnValueOnce(false);

    const response = await GET(request("mario"));

    expect(response.status).toBe(503);
    expect(searchDirectoryEmployees).not.toHaveBeenCalled();
  });

  it("annotates directory hits with local user id, actor, and banned status", async () => {
    vi.mocked(getCurrentUser).mockResolvedValueOnce({
      id: "u-admin",
      actor: "admin",
    } as any);
    vi.mocked(searchDirectoryEmployees).mockResolvedValueOnce([
      {
        oid: OID_A,
        displayName: "Mario Rossi",
        firstName: "Mario",
        lastName: "Rossi",
        email: "mario@spindox.it",
        jobTitle: "Engineer",
        department: "Tech",
      },
      {
        oid: OID_B,
        displayName: "Elena Bianchi",
        firstName: "Elena",
        lastName: "Bianchi",
        email: "elena@spindox.it",
        jobTitle: null,
        department: null,
      },
    ]);
    vi.mocked(prisma.account.findMany).mockResolvedValueOnce([
      {
        accountId: OID_A,
        user: { id: "local-1", actor: "owner", banned: true },
      },
    ] as any);

    const response = await GET(request("ma"));

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    await expect(response.json()).resolves.toEqual({
      users: [
        {
          oid: OID_A,
          displayName: "Mario Rossi",
          firstName: "Mario",
          lastName: "Rossi",
          email: "mario@spindox.it",
          jobTitle: "Engineer",
          department: "Tech",
          localUserId: "local-1",
          actor: "owner",
          banned: true,
        },
        {
          oid: OID_B,
          displayName: "Elena Bianchi",
          firstName: "Elena",
          lastName: "Bianchi",
          email: "elena@spindox.it",
          jobTitle: null,
          department: null,
          localUserId: null,
          actor: null,
          banned: false,
        },
      ],
    });
  });

  it("returns 502 when Graph search throws", async () => {
    vi.mocked(getCurrentUser).mockResolvedValueOnce({
      id: "u-1",
      actor: "owner",
    } as any);
    vi.mocked(searchDirectoryEmployees).mockRejectedValueOnce(
      new Error("graph timeout"),
    );

    const response = await GET(request("mario"));

    expect(response.status).toBe(502);
  });
});
