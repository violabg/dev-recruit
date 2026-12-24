/**
 * Tests for the user-management server actions (lib/actions/users.ts).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver({
    user: {
      findUnique: vi.fn(),
      count: vi.fn(),
    },
    session: { findFirst: vi.fn() },
  }),
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      revokeUserSession: vi.fn(),
      revokeUserSessions: vi.fn(),
    },
  },
}));

vi.mock("@/lib/services/microsoft-directory", () => ({
  ensureMicrosoftDirectoryUser: vi.fn(),
}));

vi.mock("@/lib/services/user-deletion", () => ({
  deleteUser: vi.fn(),
}));

vi.mock("@/lib/utils/cache-utils", () => ({
  invalidateUserCache: vi.fn(),
  invalidateUserDeletionCache: vi.fn(),
}));

vi.mock("@/lib/services/users", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/services/users")>();
  return {
    ...actual,
    setUserActor: vi.fn(),
    banUser: vi.fn(),
    unbanUser: vi.fn(),
  };
});

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  notFound: vi.fn(),
  unstable_rethrow: vi.fn(),
}));

vi.mock("@/lib/services/logger", () => ({
  logger: { error: vi.fn() },
  aiLogger: { warn: vi.fn(), error: vi.fn() },
  authLogger: { error: vi.fn() },
}));

import {
  banUserAction,
  deleteUserAction,
  provisionDirectoryUserAction,
  revokeUserSessionAction,
  revokeUserSessionsAction,
  setUserActorAction,
  unbanUserAction,
} from "@/lib/actions/users";
import { auth } from "@/lib/auth";
import { requireAdmin, requireSignedInAdmin } from "@/lib/auth-server";
import { db } from "@/lib/db";
import { delegatesOf } from "@/tests/mocks/memory-db";
import { ensureMicrosoftDirectoryUser } from "@/lib/services/microsoft-directory";
import { deleteUser } from "@/lib/services/user-deletion";
import { UserError } from "@/lib/services/user-error";
import { banUser, setUserActor, unbanUser } from "@/lib/services/users";
import {
  invalidateUserCache,
  invalidateUserDeletionCache,
} from "@/lib/utils/cache-utils";

/** What the mocked queries answer, and what they were asked */
const prisma = delegatesOf(db);

const ADMIN_ONLY_MESSAGE = "Operazione riservata agli amministratori";
const VALID_OID = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";

function target(overrides: Record<string, unknown> = {}): any {
  return {
    id: "u-2",
    actor: "interviewer",
    banned: false,
    email: "anna@spindox.it",
    ...overrides,
  };
}

function expectNoAdminApiCall() {
  for (const fn of Object.values(auth.api)) {
    expect(fn).not.toHaveBeenCalled();
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("POC_MODE", "false");
  vi.mocked(requireAdmin).mockResolvedValue({
    id: "admin-1",
    actor: "admin",
  } as any);
  vi.mocked(requireSignedInAdmin).mockResolvedValue({
    id: "admin-1",
    actor: "admin",
  } as any);
});

afterEach(() => {
  vi.unstubAllEnvs();
  delete process.env.POC_MODE;
});

describe("admin guard on every action", () => {
  it("refuses provisionDirectoryUserAction when requireSignedInAdmin rejects", async () => {
    vi.mocked(requireSignedInAdmin).mockRejectedValueOnce(
      new UserError(ADMIN_ONLY_MESSAGE),
    );

    const result = await provisionDirectoryUserAction({
      oid: VALID_OID,
      actor: "owner",
    });

    expect(result).toEqual({ success: false, error: ADMIN_ONLY_MESSAGE });
    expect(ensureMicrosoftDirectoryUser).not.toHaveBeenCalled();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(setUserActor).not.toHaveBeenCalled();
  });

  const actions: [string, () => Promise<unknown>][] = [
    ["setUserActorAction", () => setUserActorAction("u-2", "interviewer")],
    ["banUserAction", () => banUserAction("u-2", { reason: "abuso" })],
    ["unbanUserAction", () => unbanUserAction("u-2")],
    ["revokeUserSessionAction", () => revokeUserSessionAction("u-2", "s-1")],
    ["revokeUserSessionsAction", () => revokeUserSessionsAction("u-2")],
  ];

  for (const [name, action] of actions) {
    it(`refuses ${name} to a non-administrator before parsing`, async () => {
      vi.mocked(requireAdmin).mockRejectedValueOnce(
        new UserError(ADMIN_ONLY_MESSAGE),
      );

      const result = await action();

      expect(result).toEqual({ success: false, error: ADMIN_ONLY_MESSAGE });
      expectNoAdminApiCall();
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
      expect(setUserActor).not.toHaveBeenCalled();
      expect(banUser).not.toHaveBeenCalled();
      expect(unbanUser).not.toHaveBeenCalled();
      expect(prisma.session.findFirst).not.toHaveBeenCalled();
    });
  }
});

describe("provisionDirectoryUserAction", () => {
  it("validates the GUID before calling Graph provisioning", async () => {
    const result = await provisionDirectoryUserAction({
      oid: "not-a-guid",
      actor: "interviewer",
    });

    expect(result).toEqual({
      success: false,
      error: "Dipendente Spindox non valido",
    });
    expect(ensureMicrosoftDirectoryUser).not.toHaveBeenCalled();
  });

  it("provisions an employee and promotes actor when different", async () => {
    vi.mocked(ensureMicrosoftDirectoryUser).mockResolvedValueOnce({
      userId: "u-new",
      created: true,
      banned: false,
    });
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(
      target({ id: "u-new", actor: "interviewer" }),
    );

    const result = await provisionDirectoryUserAction({
      oid: VALID_OID,
      actor: "owner",
    });

    expect(result).toEqual({ success: true, userId: "u-new" });
    expect(ensureMicrosoftDirectoryUser).toHaveBeenCalledWith(db, VALID_OID);
    expect(setUserActor).toHaveBeenCalledWith(db, "u-new", "owner");
    expect(invalidateUserCache).toHaveBeenCalled();
  });

  it("does not rewrite actor when it already matches", async () => {
    vi.mocked(ensureMicrosoftDirectoryUser).mockResolvedValueOnce({
      userId: "u-new",
      created: false,
      banned: false,
    });
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(
      target({ id: "u-new", actor: "interviewer" }),
    );

    const result = await provisionDirectoryUserAction({
      oid: VALID_OID,
      actor: "interviewer",
    });

    expect(result).toEqual({ success: true, userId: "u-new" });
    expect(setUserActor).not.toHaveBeenCalled();
    expect(invalidateUserCache).toHaveBeenCalled();
  });

  it("prevents an admin from changing their own actor through provisioning", async () => {
    vi.mocked(ensureMicrosoftDirectoryUser).mockResolvedValueOnce({
      userId: "admin-1",
      created: false,
      banned: false,
    });
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(
      target({ id: "admin-1", actor: "admin" }),
    );

    const result = await provisionDirectoryUserAction({
      oid: VALID_OID,
      actor: "owner",
    });

    expect(result).toEqual({
      success: false,
      error: "Non puoi cambiare il tuo attore",
    });
    expect(setUserActor).not.toHaveBeenCalled();
  });

  it("prevents demoting the last active admin through provisioning", async () => {
    vi.mocked(ensureMicrosoftDirectoryUser).mockResolvedValueOnce({
      userId: "u-2",
      created: false,
      banned: false,
    });
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(
      target({ id: "u-2", actor: "admin" }),
    );
    vi.mocked(prisma.user.count).mockResolvedValueOnce(1);

    const result = await provisionDirectoryUserAction({
      oid: VALID_OID,
      actor: "owner",
    });

    expect(result).toEqual({
      success: false,
      error: "Deve restare almeno un amministratore attivo",
    });
    expect(setUserActor).not.toHaveBeenCalled();
  });
});

describe("setUserActorAction", () => {
  it("refuses a change of your own actor", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(
      target({ id: "admin-1", actor: "admin" }),
    );

    const result = await setUserActorAction("admin-1", "interviewer");

    expect(result).toEqual({
      success: false,
      error: "Non puoi cambiare il tuo attore",
    });
    expect(setUserActor).not.toHaveBeenCalled();
  });

  it("refuses to demote the last active administrator", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(
      target({ actor: "admin" }),
    );
    vi.mocked(prisma.user.count).mockResolvedValueOnce(1);

    const result = await setUserActorAction("u-2", "interviewer");

    expect(result).toEqual({
      success: false,
      error: "Deve restare almeno un amministratore attivo",
    });
    expect(prisma.user.count).toHaveBeenCalledWith({
      where: { actor: "admin", banned: false },
    });
    expect(setUserActor).not.toHaveBeenCalled();
  });

  it("demotes an administrator when another one remains", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(
      target({ actor: "admin" }),
    );
    vi.mocked(prisma.user.count).mockResolvedValueOnce(2);

    const result = await setUserActorAction("u-2", "interviewer");

    expect(result).toEqual({ success: true });
    expect(setUserActor).toHaveBeenCalledWith(db, "u-2", "interviewer");
    expect(invalidateUserCache).toHaveBeenCalled();
  });

  it("promotes a user without counting administrators", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(target());

    const result = await setUserActorAction("u-2", "admin");

    expect(result).toEqual({ success: true });
    expect(prisma.user.count).not.toHaveBeenCalled();
    expect(setUserActor).toHaveBeenCalledWith(db, "u-2", "admin");
  });

  it("refuses an unknown actor", async () => {
    const result = await setUserActorAction("u-2", "boss" as any);

    expect(result).toEqual({ success: false, error: "Attore non valido" });
    expect(setUserActor).not.toHaveBeenCalled();
  });

  it("refuses a missing target", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(null);

    const result = await setUserActorAction("missing", "interviewer");

    expect(result).toEqual({ success: false, error: "Utente non trovato" });
    expect(setUserActor).not.toHaveBeenCalled();
  });
});

describe("banUserAction", () => {
  it("refuses to block yourself", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(
      target({ id: "admin-1", actor: "admin" }),
    );

    const result = await banUserAction("admin-1", { reason: "abuso" });

    expect(result).toEqual({
      success: false,
      error: "Non puoi bloccare il tuo account",
    });
    expect(banUser).not.toHaveBeenCalled();
  });

  it("refuses to block the last active administrator", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(
      target({ actor: "admin" }),
    );
    vi.mocked(prisma.user.count).mockResolvedValueOnce(1);

    const result = await banUserAction("u-2", { reason: "abuso" });

    expect(result).toEqual({
      success: false,
      error: "Deve restare almeno un amministratore attivo",
    });
    expect(banUser).not.toHaveBeenCalled();
  });

  it("blocks the user with the reason through the users service", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(target());

    const result = await banUserAction("u-2", { reason: "abuso" });

    expect(result).toEqual({ success: true });
    expect(banUser).toHaveBeenCalledWith(db, "u-2", "abuso");
    expect(invalidateUserCache).toHaveBeenCalled();
  });

  it("leaves the cache untouched when the service refuses", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(target());
    vi.mocked(banUser).mockRejectedValueOnce(
      new UserError("Elemento non trovato"),
    );

    const result = await banUserAction("u-2", { reason: "abuso" });

    expect(result).toEqual({ success: false, error: "Elemento non trovato" });
    expect(invalidateUserCache).not.toHaveBeenCalled();
  });
});

describe("unbanUserAction", () => {
  it("lifts the block through the users service", async () => {
    const result = await unbanUserAction("u-2");

    expect(result).toEqual({ success: true });
    expect(unbanUser).toHaveBeenCalledWith(db, "u-2");
    expect(invalidateUserCache).toHaveBeenCalled();
  });

  it("surfaces a service refusal", async () => {
    vi.mocked(unbanUser).mockRejectedValueOnce(
      new UserError("Elemento non trovato"),
    );

    const result = await unbanUserAction("u-2");

    expect(result).toEqual({ success: false, error: "Elemento non trovato" });
    expect(invalidateUserCache).not.toHaveBeenCalled();
  });
});

describe("deleteUserAction", () => {
  it("refuses a non-admin caller via requireSignedInAdmin", async () => {
    vi.mocked(requireSignedInAdmin).mockRejectedValueOnce(
      new UserError(ADMIN_ONLY_MESSAGE),
    );

    const result = await deleteUserAction("u-2");

    expect(result).toEqual({ success: false, error: ADMIN_ONLY_MESSAGE });
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("delegates deletion and invalidates reassigned collections", async () => {
    vi.mocked(deleteUser).mockResolvedValueOnce({
      deletedUserId: "u-2",
      reassignedToUserId: "admin-1",
      reassignedPositionIds: ["pos-1", "pos-2"],
    });

    const result = await deleteUserAction("u-2", {
      reassignToUserId: "admin-1",
    });

    expect(result).toEqual({
      success: true,
      deletedUserId: "u-2",
      reassignedToUserId: "admin-1",
    });
    expect(deleteUser).toHaveBeenCalledWith(db, {
      actorId: "admin-1",
      targetId: "u-2",
      reassignToUserId: "admin-1",
    });
    expect(invalidateUserDeletionCache).toHaveBeenCalledWith({
      reassigned: true,
      positionIds: ["pos-1", "pos-2"],
    });
  });

  it("invalidates only users cache when nothing was reassigned", async () => {
    vi.mocked(deleteUser).mockResolvedValueOnce({
      deletedUserId: "u-2",
      reassignedToUserId: null,
      reassignedPositionIds: [],
    });

    const result = await deleteUserAction("u-2");

    expect(result).toEqual({
      success: true,
      deletedUserId: "u-2",
      reassignedToUserId: null,
    });
    expect(invalidateUserDeletionCache).toHaveBeenCalledWith({
      reassigned: false,
      positionIds: [],
    });
  });
});

describe("session actions under the POC flag", () => {
  beforeEach(() => {
    vi.stubEnv("POC_MODE", "true");
  });

  it("refuses to close a session", async () => {
    const result = await revokeUserSessionAction("u-2", "s-1");

    expect(result).toEqual({
      success: false,
      error: "Non disponibile nella modalità POC",
    });
    expect(prisma.session.findFirst).not.toHaveBeenCalled();
  });

  it("refuses to close every session", async () => {
    const result = await revokeUserSessionsAction("u-2");

    expect(result).toEqual({
      success: false,
      error: "Non disponibile nella modalità POC",
    });
    expect(auth.api.revokeUserSessions).not.toHaveBeenCalled();
  });
});

describe("revokeUserSessionAction", () => {
  it("reads the token of a session that belongs to the user", async () => {
    vi.mocked(prisma.session.findFirst).mockResolvedValueOnce({
      token: "tok",
    } as any);

    const result = await revokeUserSessionAction("u-2", "s-1");

    expect(result).toEqual({ success: true });
    expect(prisma.session.findFirst).toHaveBeenCalledWith({
      where: { id: "s-1", userId: "u-2" },
      select: { token: true },
    });
    expect(auth.api.revokeUserSession).toHaveBeenCalledWith(
      expect.objectContaining({ body: { sessionToken: "tok" } }),
    );
    expect(invalidateUserCache).toHaveBeenCalled();
  });

  it("reports a session that is not the user's", async () => {
    vi.mocked(prisma.session.findFirst).mockResolvedValueOnce(null);

    const result = await revokeUserSessionAction("u-2", "s-1");

    expect(result).toEqual({ success: false, error: "Sessione non trovata" });
    expect(auth.api.revokeUserSession).not.toHaveBeenCalled();
  });
});

describe("revokeUserSessionsAction", () => {
  it("closes every session of the user", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(target());

    const result = await revokeUserSessionsAction("u-2");

    expect(result).toEqual({ success: true });
    expect(auth.api.revokeUserSessions).toHaveBeenCalledWith(
      expect.objectContaining({ body: { userId: "u-2" } }),
    );
    expect(invalidateUserCache).toHaveBeenCalled();
  });
});
