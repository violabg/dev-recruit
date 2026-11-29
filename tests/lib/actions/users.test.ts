/**
 * Tests for the user-management server actions (lib/actions/users.ts).
 * Every action is admin-guarded and returns an ActionResult, never throws.
 * The domain writers are mocked: the actions only check, parse, delegate and
 * invalidate.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  default: {
    user: {
      findUnique: vi.fn(),
      count: vi.fn(),
    },
    session: { findFirst: vi.fn() },
  },
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      createUser: vi.fn(),
      adminUpdateUser: vi.fn(),
      setUserPassword: vi.fn(),
      revokeUserSession: vi.fn(),
      revokeUserSessions: vi.fn(),
    },
  },
}));

vi.mock("@/lib/utils/cache-utils", () => ({
  invalidateUserCache: vi.fn(),
}));

vi.mock("@/lib/services/mcp-access", () => ({
  revokeAllMcpTokensForUser: vi.fn(),
}));

vi.mock("@/lib/services/users", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/services/users")>();
  return {
    ...actual,
    setUserActor: vi.fn(),
    updateUserData: vi.fn(),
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
  createUserAction,
  revokeUserSessionAction,
  revokeUserSessionsAction,
  setUserActorAction,
  setUserEmailVerifiedAction,
  setUserPasswordAction,
  unbanUserAction,
  updateUserAction,
} from "@/lib/actions/users";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { revokeAllMcpTokensForUser } from "@/lib/services/mcp-access";
import { UserError } from "@/lib/services/user-error";
import {
  banUser,
  setUserActor,
  unbanUser,
  updateUserData,
} from "@/lib/services/users";
import { invalidateUserCache } from "@/lib/utils/cache-utils";

const ADMIN_ONLY_MESSAGE = "Operazione riservata agli amministratori";

const createValues = {
  firstName: "Anna",
  lastName: "Rossi",
  email: "anna@x.it",
  password: "password123",
  actor: "admin",
  emailVerified: true,
};

const userData = {
  firstName: "Anna",
  lastName: "Rossi",
  email: "anna@x.it",
};

const passwordValues = {
  password: "password123",
  confirmPassword: "password123",
};

function target(overrides: Record<string, unknown> = {}): any {
  return {
    id: "u-2",
    actor: "interviewer",
    banned: false,
    email: "anna@x.it",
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
});

afterEach(() => {
  vi.unstubAllEnvs();
  delete process.env.POC_MODE;
});

describe("admin guard on every action", () => {
  const actions: [string, () => Promise<unknown>][] = [
    ["createUserAction", () => createUserAction(createValues as any)],
    ["updateUserAction", () => updateUserAction("u-2", userData as any)],
    ["setUserActorAction", () => setUserActorAction("u-2", "interviewer")],
    ["setUserEmailVerifiedAction", () => setUserEmailVerifiedAction("u-2", true)],
    ["setUserPasswordAction", () => setUserPasswordAction("u-2", passwordValues)],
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
      expect(updateUserData).not.toHaveBeenCalled();
      expect(banUser).not.toHaveBeenCalled();
      expect(unbanUser).not.toHaveBeenCalled();
      expect(prisma.session.findFirst).not.toHaveBeenCalled();
    });
  }
});

describe("createUserAction", () => {
  it("refuses an email already in use", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({
      id: "existing",
    } as any);
    const result = await createUserAction(createValues as any);

    expect(result).toEqual({
      success: false,
      error: "Esiste già un utente con questa email",
    });
    expect(auth.api.createUser).not.toHaveBeenCalled();
  });

  it("creates the user, sets its actor, verifies the email and returns the id", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(null);
    vi.mocked(auth.api.createUser).mockResolvedValueOnce({
      user: { id: "u-new" },
    } as any);

    const result = await createUserAction(createValues as any);

    expect(result).toEqual({ success: true, userId: "u-new" });
    expect(auth.api.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          email: "anna@x.it",
          password: "password123",
          name: "Anna Rossi",
          role: "admin",
          data: { firstName: "Anna", lastName: "Rossi" },
        },
      }),
    );
    expect(setUserActor).toHaveBeenCalledWith(prisma, "u-new", "admin");
    expect(auth.api.adminUpdateUser).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { userId: "u-new", data: { emailVerified: true } },
      }),
    );
    expect(invalidateUserCache).toHaveBeenCalledWith("u-new");
  });

  it("creates a plain account for a non-admin actor", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(null);
    vi.mocked(auth.api.createUser).mockResolvedValueOnce({
      user: { id: "u-new" },
    } as any);

    await createUserAction({
      ...createValues,
      actor: "interviewer",
      emailVerified: false,
    } as any);

    expect(auth.api.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ role: "user" }),
      }),
    );
    expect(setUserActor).toHaveBeenCalledWith(prisma, "u-new", "interviewer");
    expect(auth.api.adminUpdateUser).not.toHaveBeenCalled();
  });

  it("returns the validation message for a short password", async () => {
    const result = await createUserAction({
      ...createValues,
      password: "1234567",
    } as any);

    expect(result).toEqual({
      success: false,
      error: "La password deve avere almeno 8 caratteri",
    });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(auth.api.createUser).not.toHaveBeenCalled();
  });
});

describe("updateUserAction", () => {
  it("writes the data through the users service", async () => {
    const result = await updateUserAction("u-2", userData as any);

    expect(result).toEqual({ success: true });
    expect(updateUserData).toHaveBeenCalledWith(prisma, "u-2", {
      firstName: "Anna",
      lastName: "Rossi",
      email: "anna@x.it",
    });
    expect(invalidateUserCache).toHaveBeenCalledWith("u-2");
    expect(auth.api.adminUpdateUser).not.toHaveBeenCalled();
  });

  it("surfaces the duplicate email message of the service", async () => {
    vi.mocked(updateUserData).mockRejectedValueOnce(
      new UserError("Email già in uso da un altro utente"),
    );

    const result = await updateUserAction("u-2", userData as any);

    expect(result).toEqual({
      success: false,
      error: "Email già in uso da un altro utente",
    });
    expect(invalidateUserCache).not.toHaveBeenCalled();
  });

  it("refuses a malformed email before calling the service", async () => {
    const result = await updateUserAction("u-2", {
      ...userData,
      email: "not-an-email",
    } as any);

    expect(result).toEqual({ success: false, error: "Email non valida" });
    expect(updateUserData).not.toHaveBeenCalled();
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
    expect(setUserActor).toHaveBeenCalledWith(prisma, "u-2", "interviewer");
    expect(invalidateUserCache).toHaveBeenCalledWith("u-2");
  });

  it("promotes a user without counting administrators", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(target());

    const result = await setUserActorAction("u-2", "admin");

    expect(result).toEqual({ success: true });
    expect(prisma.user.count).not.toHaveBeenCalled();
    expect(setUserActor).toHaveBeenCalledWith(prisma, "u-2", "admin");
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

describe("setUserEmailVerifiedAction", () => {
  it("refuses a change of your own verification", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(
      target({ id: "admin-1", actor: "admin" }),
    );

    const result = await setUserEmailVerifiedAction("admin-1", true);

    expect(result).toEqual({
      success: false,
      error: "Non puoi cambiare la verifica della tua email",
    });
    expect(auth.api.adminUpdateUser).not.toHaveBeenCalled();
  });

  it("sets the verification flag", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(target());

    const result = await setUserEmailVerifiedAction("u-2", true);

    expect(result).toEqual({ success: true });
    expect(auth.api.adminUpdateUser).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { userId: "u-2", data: { emailVerified: true } },
      }),
    );
    expect(invalidateUserCache).toHaveBeenCalledWith("u-2");
  });
});

describe("setUserPasswordAction", () => {
  it("refuses a mismatched confirmation", async () => {
    const result = await setUserPasswordAction("u-2", {
      password: "password123",
      confirmPassword: "password124",
    });

    expect(result).toEqual({
      success: false,
      error: "Le password non corrispondono",
    });
    expect(auth.api.setUserPassword).not.toHaveBeenCalled();
  });

  it("sets the new password", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(target());

    const result = await setUserPasswordAction("u-2", passwordValues);

    expect(result).toEqual({ success: true });
    expect(auth.api.setUserPassword).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { userId: "u-2", newPassword: "password123" },
      }),
    );
    expect(invalidateUserCache).toHaveBeenCalledWith("u-2");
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
    expect(banUser).toHaveBeenCalledWith(prisma, "u-2", "abuso");
    expect(invalidateUserCache).toHaveBeenCalledWith("u-2");
    expect((auth.api as any).banUser).toBeUndefined();
  });

  it("revokes every MCP token of the user after the ban", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(target());

    await banUserAction("u-2", { reason: "abuso" });

    expect(revokeAllMcpTokensForUser).toHaveBeenCalledWith(prisma, "u-2");
    expect(
      vi.mocked(banUser).mock.invocationCallOrder[0],
    ).toBeLessThan(
      vi.mocked(revokeAllMcpTokensForUser).mock.invocationCallOrder[0],
    );
  });

  it("revokes nothing when the service refuses", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(target());
    vi.mocked(banUser).mockRejectedValueOnce(
      new UserError("Elemento non trovato"),
    );

    const result = await banUserAction("u-2", { reason: "abuso" });

    expect(result).toEqual({ success: false, error: "Elemento non trovato" });
    expect(revokeAllMcpTokensForUser).not.toHaveBeenCalled();
  });
});

describe("unbanUserAction", () => {
  it("lifts the block through the users service", async () => {
    const result = await unbanUserAction("u-2");

    expect(result).toEqual({ success: true });
    expect(unbanUser).toHaveBeenCalledWith(prisma, "u-2");
    expect(invalidateUserCache).toHaveBeenCalledWith("u-2");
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

describe("login-only actions under the POC flag", () => {
  beforeEach(() => {
    vi.stubEnv("POC_MODE", "true");
  });

  it("refuses to create a user", async () => {
    const result = await createUserAction(createValues as any);

    expect(result).toEqual({
      success: false,
      error: "Non disponibile nella modalità POC",
    });
    expect(auth.api.createUser).not.toHaveBeenCalled();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it("refuses to set a password", async () => {
    const result = await setUserPasswordAction("u-2", passwordValues);

    expect(result).toEqual({
      success: false,
      error: "Non disponibile nella modalità POC",
    });
    expect(auth.api.setUserPassword).not.toHaveBeenCalled();
  });

  it("refuses to change the email verification", async () => {
    const result = await setUserEmailVerifiedAction("u-2", true);

    expect(result).toEqual({
      success: false,
      error: "Non disponibile nella modalità POC",
    });
    expect(auth.api.adminUpdateUser).not.toHaveBeenCalled();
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
    expect(invalidateUserCache).toHaveBeenCalledWith("u-2");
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
    expect(invalidateUserCache).toHaveBeenCalledWith("u-2");
  });
});
