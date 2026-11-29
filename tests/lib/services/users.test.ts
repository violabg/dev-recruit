/**
 * Tests for the pure domain rules of user management (lib/services/users.ts).
 * Hand-built clients: no Prisma, no database, no network.
 */

import {
  assertKeepsActiveAdmin,
  assertNotSelf,
  banUser,
  callAdminApi,
  makeAdmin,
  recordLastLogin,
  setUserActor,
  unbanUser,
  updateUserData,
} from "@/lib/services/users";
import { UserError } from "@/lib/services/user-error";
import { describe, expect, it, vi } from "vitest";

function countClient(count = vi.fn()) {
  return { user: { count } };
}

function makeAdminClient(
  findUnique = vi.fn(),
  update = vi.fn()
) {
  return { user: { findUnique, update } };
}

describe("assertNotSelf", () => {
  it("accepts an operation on someone else", () => {
    expect(() =>
      assertNotSelf("admin-1", "user-2", "Non puoi farlo")
    ).not.toThrow();
  });

  it("refuses an operation on your own record", () => {
    expect(() =>
      assertNotSelf("admin-1", "admin-1", "Non puoi farlo")
    ).toThrow(new UserError("Non puoi farlo"));
  });
});

describe("assertKeepsActiveAdmin", () => {
  it("does not count anything for a non-admin target", async () => {
    const client = countClient();

    await expect(
      assertKeepsActiveAdmin(client, {
        id: "u-1",
        actor: "interviewer",
        banned: false,
      })
    ).resolves.toBeUndefined();

    expect(client.user.count).not.toHaveBeenCalled();
  });

  it("does not count anything for a banned admin", async () => {
    const client = countClient();

    await expect(
      assertKeepsActiveAdmin(client, { id: "u-1", actor: "admin", banned: true })
    ).resolves.toBeUndefined();

    expect(client.user.count).not.toHaveBeenCalled();
  });

  it("refuses when the target is the last active administrator", async () => {
    const client = countClient(vi.fn().mockResolvedValue(1));

    await expect(
      assertKeepsActiveAdmin(client, { id: "u-1", actor: "admin", banned: false })
    ).rejects.toThrow("Deve restare almeno un amministratore attivo");

    expect(client.user.count).toHaveBeenCalledWith({
      where: { actor: "admin", banned: false },
    });
  });

  it("allows the change when another active administrator remains", async () => {
    const client = countClient(vi.fn().mockResolvedValue(2));

    await expect(
      assertKeepsActiveAdmin(client, {
        id: "u-1",
        actor: "admin",
        banned: null,
      })
    ).resolves.toBeUndefined();

    expect(client.user.count).toHaveBeenCalledWith({
      where: { actor: "admin", banned: false },
    });
  });
});

describe("callAdminApi", () => {
  it("resolves with the value of the call", async () => {
    await expect(callAdminApi(() => Promise.resolve("ok"))).resolves.toBe("ok");
  });

  it("maps a code carried on the error body", async () => {
    const error = Object.assign(new Error("refused"), {
      body: { code: "YOU_CANNOT_BAN_YOURSELF" },
    });

    await expect(callAdminApi(() => Promise.reject(error))).rejects.toThrow(
      "Non puoi bloccare il tuo account"
    );
  });

  it("maps a code carried on the error itself", async () => {
    const error = Object.assign(new Error("refused"), {
      code: "USER_NOT_FOUND",
    });

    await expect(callAdminApi(() => Promise.reject(error))).rejects.toBeInstanceOf(
      UserError
    );
    await expect(callAdminApi(() => Promise.reject(error))).rejects.toThrow(
      "Utente non trovato"
    );
  });

  it("maps a duplicate email", async () => {
    const error = { body: { code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" } };

    await expect(callAdminApi(() => Promise.reject(error))).rejects.toThrow(
      "Esiste già un utente con questa email"
    );
  });

  it("maps a short password", async () => {
    const error = { code: "PASSWORD_TOO_SHORT" };

    await expect(callAdminApi(() => Promise.reject(error))).rejects.toThrow(
      "La password deve avere almeno 8 caratteri"
    );
  });

  it("maps a forbidden status to the admin-only message", async () => {
    const error = { status: "FORBIDDEN" };

    await expect(callAdminApi(() => Promise.reject(error))).rejects.toThrow(
      "Operazione riservata agli amministratori"
    );
  });

  it("rethrows an unknown error unchanged", async () => {
    const boom = new Error("boom");

    await expect(callAdminApi(() => Promise.reject(boom))).rejects.toBe(boom);
  });
});

describe("recordLastLogin", () => {
  const createdAt = new Date("2026-11-17T09:00:00.000Z");

  function loginClient(update = vi.fn()) {
    return { user: { update } };
  }

  it("writes the session creation time", async () => {
    const client = loginClient();

    await recordLastLogin(client, { userId: "u-1", createdAt });

    expect(client.user.update).toHaveBeenCalledWith({
      where: { id: "u-1" },
      data: { lastLoginAt: createdAt },
    });
  });

  it("falls back to the passed now when the session has no creation time", async () => {
    const client = loginClient();
    const now = new Date("2026-11-17T10:00:00.000Z");

    await recordLastLogin(client, { userId: "u-1", createdAt: null }, now);

    expect(client.user.update).toHaveBeenCalledWith({
      where: { id: "u-1" },
      data: { lastLoginAt: now },
    });
  });

  it("swallows a failure instead of breaking sign-in", async () => {
    const client = loginClient(vi.fn().mockRejectedValue(new Error("db down")));

    await expect(
      recordLastLogin(client, { userId: "u-1", createdAt })
    ).resolves.toBeUndefined();
  });
});

describe("makeAdmin", () => {
  it("promotes an existing plain user", async () => {
    const client = makeAdminClient(
      vi.fn().mockResolvedValue({
        id: "u-1",
        actor: "interviewer",
        banned: false,
        emailVerified: false,
      })
    );

    await expect(makeAdmin(client, "anna@x.it")).resolves.toEqual({
      status: "promoted",
      userId: "u-1",
      email: "anna@x.it",
    });

    expect(client.user.update).toHaveBeenCalledWith({
      where: { id: "u-1" },
      data: {
        actor: "admin",
        role: "admin",
        emailVerified: true,
        banned: false,
        banReason: null,
        banExpires: null,
      },
    });
  });

  it("reports an already active verified administrator and still writes", async () => {
    const client = makeAdminClient(
      vi.fn().mockResolvedValue({
        id: "u-1",
        actor: "admin",
        banned: false,
        emailVerified: true,
      })
    );

    await expect(makeAdmin(client, "anna@x.it")).resolves.toMatchObject({
      status: "already-admin",
    });

    expect(client.user.update).toHaveBeenCalled();
  });

  it("trims and lower-cases the email before looking the user up", async () => {
    const client = makeAdminClient(
      vi.fn().mockResolvedValue({
        id: "u-1",
        actor: "interviewer",
        banned: false,
        emailVerified: false,
      })
    );

    await makeAdmin(client, " Anna@X.it ");

    expect(client.user.findUnique).toHaveBeenCalledWith({
      where: { email: "anna@x.it" },
      select: { id: true, actor: true, banned: true, emailVerified: true },
    });
    await expect(makeAdmin(client, " Anna@X.it ")).resolves.toMatchObject({
      email: "anna@x.it",
    });
  });

  it("refuses an email with no account and never creates one", async () => {
    const client = makeAdminClient(vi.fn().mockResolvedValue(null));

    await expect(makeAdmin(client, "anna@x.it")).rejects.toThrow(
      "Nessun utente con email anna@x.it"
    );

    expect(client.user.update).not.toHaveBeenCalled();
  });

  it("refuses an empty email", async () => {
    const client = makeAdminClient();

    await expect(makeAdmin(client, "   ")).rejects.toThrow(
      "Indica l'email dell'utente"
    );

    expect(client.user.findUnique).not.toHaveBeenCalled();
  });
});

describe("setUserActor", () => {
  function actorClient(update = vi.fn()) {
    return { user: { update } };
  }

  it("writes the admin actor with the admin role", async () => {
    const client = actorClient();

    await setUserActor(client as any, "u-1", "admin");

    expect(client.user.update).toHaveBeenCalledWith({
      where: { id: "u-1" },
      data: { actor: "admin", role: "admin" },
    });
  });

  it("writes any other actor with the plain user role", async () => {
    const client = actorClient();

    await setUserActor(client as any, "u-1", "owner");

    expect(client.user.update).toHaveBeenCalledWith({
      where: { id: "u-1" },
      data: { actor: "owner", role: "user" },
    });
  });

  it("keeps the role in step for an interviewer", async () => {
    const client = actorClient();

    await setUserActor(client as any, "u-1", "interviewer");

    expect(client.user.update).toHaveBeenCalledWith({
      where: { id: "u-1" },
      data: { actor: "interviewer", role: "user" },
    });
  });
});

describe("updateUserData", () => {
  function dataClient(findFirst = vi.fn(), update = vi.fn()) {
    return {
      user: { findFirst, update, delete: vi.fn(), create: vi.fn() },
    };
  }

  const data = {
    firstName: " Anna ",
    lastName: "Rossi",
    email: "anna@x.it",
  };

  it("writes the names, the display name and the email", async () => {
    const client = dataClient(vi.fn().mockResolvedValue(null));

    await updateUserData(client as any, "u-1", data);

    expect(client.user.findFirst).toHaveBeenCalledWith({
      where: { email: "anna@x.it", id: { not: "u-1" } },
      select: { id: true },
    });
    expect(client.user.update).toHaveBeenCalledWith({
      where: { id: "u-1" },
      data: {
        firstName: " Anna ",
        lastName: "Rossi",
        email: "anna@x.it",
        name: "Anna Rossi",
      },
    });
    expect(client.user.delete).not.toHaveBeenCalled();
    expect(client.user.create).not.toHaveBeenCalled();
  });

  it("refuses the email of another user", async () => {
    const client = dataClient(vi.fn().mockResolvedValue({ id: "u-2" }));

    await expect(updateUserData(client as any, "u-1", data)).rejects.toThrow(
      "Email già in uso da un altro utente",
    );

    expect(client.user.update).not.toHaveBeenCalled();
  });
});

describe("banUser", () => {
  function banClient(update = vi.fn(), deleteMany = vi.fn()) {
    return { user: { update }, session: { deleteMany } };
  }

  it("writes the permanent ban and ends the sessions of the user", async () => {
    const client = banClient();

    await banUser(client as any, "u-1", "abuso");

    expect(client.user.update).toHaveBeenCalledWith({
      where: { id: "u-1" },
      data: { banned: true, banReason: "abuso", banExpires: null },
    });
    expect(client.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: "u-1" },
    });
  });

  it("touches only the targeted user", async () => {
    const client = banClient();

    await banUser(client as any, "u-1", "abuso");

    expect(client.user.update).toHaveBeenCalledTimes(1);
    expect(client.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "u-1" } }),
    );
  });
});

describe("unbanUser", () => {
  it("lifts the ban and forgets its reason and expiry", async () => {
    const update = vi.fn();
    const client = { user: { update }, session: { deleteMany: vi.fn() } };

    await unbanUser(client as any, "u-1");

    expect(client.user.update).toHaveBeenCalledWith({
      where: { id: "u-1" },
      data: { banned: false, banReason: null, banExpires: null },
    });
    expect(client.session.deleteMany).not.toHaveBeenCalled();
  });
});
