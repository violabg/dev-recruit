/**
 * Tests for lib/auth-server.ts: Microsoft binding requirement, POC selector
 * gating on real signed-in admins, and the admin/user guards.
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
  redirect: vi.fn((path: string) => {
    throw new Error(`NEXT_REDIRECT ${path}`);
  }),
}));

import {
  getCurrentUser,
  getIdentity,
  getSignedInUser,
  isAdmin,
  requireAdmin,
  requireAdminPage,
  requireSignedInAdmin,
  requireUser,
  requireViewer,
} from "@/lib/auth-server";
import { auth } from "@/lib/auth";
import { db as database } from "@/lib/db";
import { delegatesOf } from "@/tests/mocks/memory-db";
import { POC_USER_FIELDS, resolvePocUser } from "@/lib/services/poc-identity";
import { UserError } from "@/lib/services/user-error";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";


const getSession = vi.mocked(auth.api.getSession);
const resolveUser = vi.mocked(resolvePocUser);
/** What the mocked queries answer, and what they were asked */
const db = delegatesOf(database);

const EXPECTED_SELECT = {
  ...Object.fromEntries(POC_USER_FIELDS.map((field) => [field, true])),
  accounts: {
    where: { providerId: "microsoft" },
    select: { id: true },
    take: 1,
  },
};

const sessionUser = {
  id: "u-1",
  name: "Marco Rossi",
  email: "marco.rossi@spindox.it",
  emailVerified: true,
  image: null,
};

const sessionRow = {
  id: "u-1",
  name: "Marco Rossi",
  email: "marco.rossi@spindox.it",
  actor: "interviewer",
  role: "user",
  banned: false,
  emailVerified: true,
  image: null,
};

const adminRow = {
  ...sessionRow,
  actor: "admin",
  role: "admin",
};

const selected = {
  id: "u-2",
  name: "Anna Conti",
  email: "anna.conti@spindox.it",
  actor: "owner",
  role: "user",
  banned: false,
  emailVerified: true,
  image: null,
};

function dbRow(row: typeof sessionRow, hasMicrosoft = true) {
  return { ...row, accounts: hasMicrosoft ? [{ id: "acc-1" }] : [] };
}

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

  it("returns the stored row of a Microsoft-linked user, read once", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue(dbRow(sessionRow));

    await expect(getCurrentUser()).resolves.toEqual(sessionRow);
    expect(db.user.findUnique).toHaveBeenCalledWith({
      where: { id: "u-1" },
      select: EXPECTED_SELECT,
    });
    expect(resolveUser).not.toHaveBeenCalled();
  });

  it("returns null when the session points at a legacy user without a Microsoft account", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue(dbRow(adminRow, false));

    await expect(getCurrentUser()).resolves.toBeNull();
    await expect(getIdentity()).resolves.toBeNull();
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

  it("lets a real signed-in admin pick who the app acts as", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValueOnce(dbRow(adminRow));
    cookieValue("u-2");
    resolveUser.mockResolvedValue(selected as any);

    await expect(getCurrentUser()).resolves.toEqual(selected);

    expect(getSession).toHaveBeenCalledTimes(1);
    expect(db.user.findUnique).toHaveBeenCalledExactlyOnceWith({
      where: { id: "u-1" },
      select: EXPECTED_SELECT,
    });
    expect(
      vi.mocked(cookies).mock.results[0]?.value.get,
    ).toHaveBeenCalledWith("dr-poc-user");
    expect(resolveUser).toHaveBeenCalledWith(database, "u-2", adminRow);
  });

  it("ignores the POC cookie for a signed-in interviewer", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValueOnce(dbRow(sessionRow));
    cookieValue("u-2");

    await expect(getCurrentUser()).resolves.toEqual(sessionRow);
    expect(cookies).not.toHaveBeenCalled();
    expect(resolveUser).not.toHaveBeenCalled();
  });

  it("ignores the POC cookie for a signed-in owner", async () => {
    const ownerRow = { ...sessionRow, actor: "owner" as const };
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValueOnce(dbRow(ownerRow));
    cookieValue("u-2");

    await expect(getCurrentUser()).resolves.toEqual(ownerRow);
    expect(cookies).not.toHaveBeenCalled();
    expect(resolveUser).not.toHaveBeenCalled();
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
});

describe("the session behind a request", () => {
  it("is checked on the database for a guard, and never renewed there", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue(dbRow(sessionRow));

    await getCurrentUser();

    expect(getSession.mock.calls[0]?.[0]).toMatchObject({
      query: { disableCookieCache: true, disableRefresh: true },
    });
  });

  it("may come from its signed cookie for a page", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue(dbRow(sessionRow));

    await getIdentity();

    expect(getSession.mock.calls[0]?.[0]).toMatchObject({
      query: { disableCookieCache: false, disableRefresh: true },
    });
  });

  it("stops at once for a banned person, whatever the cookie says", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue(dbRow({ ...adminRow, banned: true }));

    await expect(getCurrentUser()).resolves.toBeNull();
    await expect(getIdentity()).resolves.toBeNull();
  });
});

describe("getIdentity", () => {
  it("keeps who signed in apart from who the app acts as for a real admin", async () => {
    vi.stubEnv("POC_MODE", "true");
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue(dbRow(adminRow));
    cookieValue("u-2");
    resolveUser.mockResolvedValue(selected as any);

    await expect(getIdentity()).resolves.toEqual({
      signedIn: adminRow,
      actingAs: selected,
    });
  });

  it("lets a failed read reach the error page instead of closing the session", async () => {
    getSession.mockRejectedValue(new Error("database down"));

    await expect(getIdentity()).rejects.toThrow("database down");
  });
});

describe("getSignedInUser and requireSignedInAdmin", () => {
  it("ignores the POC override when checking the real signed-in admin", async () => {
    vi.stubEnv("POC_MODE", "true");
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue(dbRow(adminRow));
    cookieValue("u-2");
    resolveUser.mockResolvedValue(selected as any);

    await expect(getSignedInUser()).resolves.toEqual(adminRow);
    await expect(requireSignedInAdmin()).resolves.toEqual(adminRow);
  });

  it("refuses a non-admin in requireSignedInAdmin", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue(dbRow(sessionRow));

    await expect(requireSignedInAdmin()).rejects.toThrow(
      "Operazione riservata agli amministratori",
    );
  });

  it("throws UNAUTHENTICATED without a session in requireSignedInAdmin", async () => {
    getSession.mockResolvedValue(null as any);

    await expect(requireSignedInAdmin()).rejects.toThrow("UNAUTHENTICATED");
  });
});

describe("requireViewer", () => {
  it("sends a request without a user to the login", async () => {
    getSession.mockResolvedValue(null as any);

    await expect(requireViewer()).rejects.toThrow("NEXT_REDIRECT /auth/login");
  });

  it("returns the user the app acts as", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue(dbRow(sessionRow));

    await expect(requireViewer()).resolves.toMatchObject({ id: "u-1" });
  });
});

describe("requireUser", () => {
  it("throws UNAUTHENTICATED when no user resolves", async () => {
    getSession.mockResolvedValue(null as any);

    await expect(requireUser()).rejects.toThrow("UNAUTHENTICATED");
  });

  it("returns the session user", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue(dbRow(sessionRow));

    await expect(requireUser()).resolves.toMatchObject({ id: "u-1" });
  });

  it("returns the selected user for a real admin under the POC flag", async () => {
    vi.stubEnv("POC_MODE", "true");
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValueOnce(dbRow(adminRow));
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
    db.user.findUnique.mockResolvedValue(dbRow(sessionRow));

    await expect(requireAdmin()).rejects.toBeInstanceOf(UserError);
    await expect(requireAdmin()).rejects.toThrow(
      "Operazione riservata agli amministratori",
    );
  });

  it("refuses a Responsabile", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue(dbRow({ ...sessionRow, actor: "owner" }));

    await expect(requireAdmin()).rejects.toThrow(
      "Operazione riservata agli amministratori",
    );
  });

  it("returns the administrator with the actor of the stored user", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue(dbRow(adminRow));

    await expect(requireAdmin()).resolves.toMatchObject({
      id: "u-1",
      actor: "admin",
    });
  });
});

describe("requireAdminPage", () => {
  it("shows the not-found page to an Intervistatore", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue(dbRow(sessionRow));

    await expect(requireAdminPage()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalled();
  });

  it("returns the administrator", async () => {
    sessionFor(sessionUser);
    db.user.findUnique.mockResolvedValue(dbRow(adminRow));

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
