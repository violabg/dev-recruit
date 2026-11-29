/**
 * Tests for lib/auth-server.ts: the current user under and outside the POC
 * flag, and the admin guard beside the session check. The session is always
 * required; the cookie only picks who the app acts as.
 * The real module is imported; only better-auth, next/navigation and the POC
 * identity service are faked.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.unmock("@/lib/auth-server");

vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: vi.fn() } },
}));

vi.mock("@/lib/services/poc-identity", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/services/poc-identity")>()),
  resolvePocUser: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

import {
  getCurrentUser,
  isAdmin,
  requireAdmin,
  requireAdminPage,
  requireUser,
} from "@/lib/auth-server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  POC_USER_SELECT,
  resolvePocUser,
} from "@/lib/services/poc-identity";
import { UserError } from "@/lib/services/user-error";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";

const getSession = vi.mocked(auth.api.getSession);
const resolveUser = vi.mocked(resolvePocUser);
const db = prisma as any;

const sessionUser = {
  id: "u-1",
  name: "Marco Rossi",
  email: "marco.rossi@example.com",
  emailVerified: true,
  image: null,
};

const sessionRow = {
  id: "u-1",
  name: "Marco Rossi",
  email: "marco.rossi@example.com",
  actor: "interviewer",
  role: "user",
  banned: false,
  emailVerified: true,
  image: null,
};

const selected = {
  id: "u-2",
  name: "Anna Conti",
  email: "anna.conti@example.com",
  actor: "owner",
  role: "user",
  banned: false,
  emailVerified: true,
  image: null,
};

function sessionFor(user: unknown) {
  getSession.mockResolvedValue({ user } as any);
}

function cookieValue(value: string | undefined) {
  vi.mocked(cookies).mockReturnValue({
    get: vi.fn(() => (value === undefined ? undefined : { value })),
    set: vi.fn(),
    delete: vi.fn(),
  } as any);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("POC_MODE", "false");
});

afterEach(() => {
  vi.unstubAllEnvs();
  delete process.env.POC_MODE;
});

describe("getCurrentUser with the POC flag off", () => {
  it("returns null when there is no session", async () => {
    getSession.mockResolvedValue(null as any);

    await expect(getCurrentUser()).resolves.toBeNull();
  });

  it("returns the session user with the actor of the stored row", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue({ actor: "interviewer" });

    await expect(getCurrentUser()).resolves.toMatchObject({
      id: "u-1",
      actor: "interviewer",
    });
    expect(db.user.findUnique).toHaveBeenCalledWith({
      where: { id: "u-1" },
      select: { actor: true },
    });
    expect(resolveUser).not.toHaveBeenCalled();
  });

  it("returns null when the session points at a user that no longer exists", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue(null);

    await expect(getCurrentUser()).resolves.toBeNull();
  });
});

describe("getCurrentUser with the POC flag on", () => {
  beforeEach(() => {
    vi.stubEnv("POC_MODE", "true");
  });

  it("requires the session, then lets the cookie pick who the app acts as", async () => {
    sessionFor(sessionUser);
    db.user.findUnique
      .mockResolvedValueOnce({ actor: "interviewer" })
      .mockResolvedValueOnce(sessionRow);
    cookieValue("u-2");
    resolveUser.mockResolvedValue(selected as any);

    await expect(getCurrentUser()).resolves.toEqual(selected);

    expect(getSession).toHaveBeenCalledTimes(1);
    expect(db.user.findUnique).toHaveBeenNthCalledWith(1, {
      where: { id: "u-1" },
      select: { actor: true },
    });
    expect(db.user.findUnique).toHaveBeenNthCalledWith(2, {
      where: { id: "u-1" },
      select: POC_USER_SELECT,
    });
    expect(
      vi.mocked(cookies).mock.results[0]?.value.get,
    ).toHaveBeenCalledWith("dr-poc-user");
    expect(resolveUser).toHaveBeenCalledWith(prisma, "u-2", sessionRow);
  });

  it("returns null without a session and never resolves the cookie", async () => {
    getSession.mockResolvedValue(null as any);

    await expect(getCurrentUser()).resolves.toBeNull();
    expect(resolveUser).not.toHaveBeenCalled();
  });

  it("returns null when the session row of the signed-in user is missing", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValueOnce(null);

    await expect(getCurrentUser()).resolves.toBeNull();
    expect(resolveUser).not.toHaveBeenCalled();
  });

  it("returns null when the full row of the signed-in user is missing", async () => {
    sessionFor(sessionUser);
    db.user.findUnique
      .mockResolvedValueOnce({ actor: "interviewer" })
      .mockResolvedValueOnce(null);

    await expect(getCurrentUser()).resolves.toBeNull();
    expect(resolveUser).not.toHaveBeenCalled();
  });
});

describe("requireUser", () => {
  it("throws UNAUTHENTICATED when no user resolves", async () => {
    getSession.mockResolvedValue(null as any);

    await expect(requireUser()).rejects.toThrow("UNAUTHENTICATED");
  });

  it("returns the session user", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue({ actor: "interviewer" });

    await expect(requireUser()).resolves.toMatchObject({ id: "u-1" });
  });

  it("returns the selected user under the POC flag", async () => {
    vi.stubEnv("POC_MODE", "true");
    sessionFor(sessionUser);
    db.user.findUnique
      .mockResolvedValueOnce({ actor: "interviewer" })
      .mockResolvedValueOnce(sessionRow);
    cookieValue("u-2");
    resolveUser.mockResolvedValue(selected as any);

    await expect(requireUser()).resolves.toEqual(selected);
  });
});

describe("requireAdmin", () => {
  it("refuses a request with no session", async () => {
    getSession.mockResolvedValue(null as any);

    await expect(requireAdmin()).rejects.toThrow("UNAUTHENTICATED");
  });

  it("refuses a signed-in user who is not an administrator", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue({ actor: "interviewer" });

    await expect(requireAdmin()).rejects.toBeInstanceOf(UserError);
    await expect(requireAdmin()).rejects.toThrow(
      "Operazione riservata agli amministratori",
    );
  });

  it("refuses a Responsabile", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue({ actor: "owner" });

    await expect(requireAdmin()).rejects.toThrow(
      "Operazione riservata agli amministratori",
    );
  });

  it("returns the administrator with the actor of the stored user", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue({ actor: "admin" });

    await expect(requireAdmin()).resolves.toMatchObject({
      id: "u-1",
      actor: "admin",
    });
  });
});

describe("requireAdminPage", () => {
  it("shows the not-found page to an Intervistatore", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue({ actor: "interviewer" });

    await expect(requireAdminPage()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalled();
  });

  it("returns the administrator", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue({ actor: "admin" });

    await expect(requireAdminPage()).resolves.toMatchObject({
      id: "u-1",
      actor: "admin",
    });
    expect(notFound).not.toHaveBeenCalled();
  });
});

describe("isAdmin", () => {
  it("is true only for the admin actor", () => {
    expect(isAdmin({ actor: "admin" })).toBe(true);
    expect(isAdmin({ actor: "owner" })).toBe(false);
    expect(isAdmin({ actor: "interviewer" })).toBe(false);
    expect(isAdmin({ actor: null })).toBe(false);
    expect(isAdmin({})).toBe(false);
    expect(isAdmin(null)).toBe(false);
    expect(isAdmin(undefined)).toBe(false);
  });

  it("never reads the old role field", () => {
    expect(isAdmin({ role: "admin" } as any)).toBe(false);
  });
});
