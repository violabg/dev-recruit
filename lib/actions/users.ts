"use server";

import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/auth-server";
import { isPocMode } from "@/lib/poc";
import prisma from "@/lib/prisma";
import {
  actorTypeSchema,
  authSessionIdSchema,
  banUserSchema,
  buildDisplayName,
  createUserSchema,
  emailVerifiedSchema,
  setUserPasswordSchema,
  userDataSchema,
  userIdSchema,
  type ActorTypeValue,
  type BanUserFormData,
  type CreateUserFormData,
  type SetUserPasswordFormData,
  type UserDataFormData,
} from "@/lib/schemas/user";
import { revokeAllMcpTokensForUser } from "@/lib/services/mcp-access";
import {
  assertKeepsActiveAdmin,
  assertNotSelf,
  banUser,
  callAdminApi,
  setUserActor,
  unbanUser,
  updateUserData,
} from "@/lib/services/users";
import type { ActionResult } from "@/lib/utils/action-result";
import { invalidateUserCache } from "@/lib/utils/cache-utils";
import { headers } from "next/headers";
import { runAction, UserError } from "./run-action";

// User-management actions: administrators only (requireAdmin right after the
// session check, before parsing input). The actor, the name and the ban are
// written through Prisma, so they work without a signed-in admin session;
// the login-only controls (create, password, email verification, sessions)
// run through the better-auth admin API and are refused under the POC flag.

const DUPLICATE_EMAIL_MESSAGE = "Esiste già un utente con questa email";
const POC_MODE_MESSAGE = "Non disponibile nella modalità POC";

async function loadTarget(userId: string) {
  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, actor: true, banned: true, email: true },
  });

  if (!target) {
    throw new UserError("Utente non trovato");
  }

  return target;
}

/** Login-only actions: refused while the app runs under the POC flag. */
function assertPocOff(): void {
  if (isPocMode()) {
    throw new UserError(POC_MODE_MESSAGE);
  }
}

export async function createUserAction(
  values: CreateUserFormData,
): Promise<ActionResult<{ userId: string }>> {
  return runAction("createUserAction", async () => {
    await requireAdmin();
    assertPocOff();
    const payload = createUserSchema.parse(values);

    const existing = await prisma.user.findUnique({
      where: { email: payload.email },
      select: { id: true },
    });
    if (existing) {
      throw new UserError(DUPLICATE_EMAIL_MESSAGE);
    }

    const requestHeaders = await headers();
    const result = await callAdminApi(() =>
      auth.api.createUser({
        headers: requestHeaders,
        body: {
          email: payload.email,
          password: payload.password,
          name: buildDisplayName(payload.firstName, payload.lastName),
          role: payload.actor === "admin" ? "admin" : "user",
          data: { firstName: payload.firstName, lastName: payload.lastName },
        },
      }),
    );
    const userId = result.user.id;

    // The actor is the source of truth; the role above keeps the login in step
    await setUserActor(prisma, userId, payload.actor);

    if (payload.emailVerified) {
      // Separate call: emailVerified is not an input field of createUser.
      await callAdminApi(() =>
        auth.api.adminUpdateUser({
          headers: requestHeaders,
          body: { userId, data: { emailVerified: true } },
        }),
      );
    }

    invalidateUserCache(userId);
    return { userId };
  });
}

export async function updateUserAction(
  userId: string,
  values: UserDataFormData,
): Promise<ActionResult> {
  return runAction("updateUserAction", async () => {
    await requireAdmin();
    const id = userIdSchema.parse(userId);
    const payload = userDataSchema.parse(values);

    await updateUserData(prisma, id, payload);

    invalidateUserCache(id);
  });
}

export async function setUserActorAction(
  userId: string,
  actor: ActorTypeValue,
): Promise<ActionResult> {
  return runAction("setUserActorAction", async () => {
    const admin = await requireAdmin();
    const id = userIdSchema.parse(userId);
    const newActor = actorTypeSchema.parse(actor);
    const target = await loadTarget(id);

    assertNotSelf(admin.id, id, "Non puoi cambiare il tuo attore");
    if (newActor !== "admin") {
      await assertKeepsActiveAdmin(prisma, target);
    }

    await setUserActor(prisma, id, newActor);

    invalidateUserCache(id);
  });
}

export async function setUserEmailVerifiedAction(
  userId: string,
  emailVerified: boolean,
): Promise<ActionResult> {
  return runAction("setUserEmailVerifiedAction", async () => {
    const admin = await requireAdmin();
    assertPocOff();
    const id = userIdSchema.parse(userId);
    const value = emailVerifiedSchema.parse(emailVerified);
    await loadTarget(id);

    assertNotSelf(
      admin.id,
      id,
      "Non puoi cambiare la verifica della tua email",
    );

    // Sessions stay open: closing them is a separate, explicit command.
    const requestHeaders = await headers();
    await callAdminApi(() =>
      auth.api.adminUpdateUser({
        headers: requestHeaders,
        body: { userId: id, data: { emailVerified: value } },
      }),
    );

    invalidateUserCache(id);
  });
}

export async function setUserPasswordAction(
  userId: string,
  values: SetUserPasswordFormData,
): Promise<ActionResult> {
  return runAction("setUserPasswordAction", async () => {
    await requireAdmin();
    assertPocOff();
    const id = userIdSchema.parse(userId);
    const payload = setUserPasswordSchema.parse(values);
    await loadTarget(id);

    // Sessions stay open: closing them is a separate, explicit command.
    const requestHeaders = await headers();
    await callAdminApi(() =>
      auth.api.setUserPassword({
        headers: requestHeaders,
        body: { userId: id, newPassword: payload.password },
      }),
    );

    invalidateUserCache(id);
  });
}

export async function banUserAction(
  userId: string,
  values: BanUserFormData,
): Promise<ActionResult> {
  return runAction("banUserAction", async () => {
    const admin = await requireAdmin();
    const id = userIdSchema.parse(userId);
    const payload = banUserSchema.parse(values);
    const target = await loadTarget(id);

    assertNotSelf(admin.id, id, "Non puoi bloccare il tuo account");
    await assertKeepsActiveAdmin(prisma, target);

    // Permanent ban (no expiry); it also ends every session of the user.
    await banUser(prisma, id, payload.reason);
    // A ban also ends every MCP token of the user
    await revokeAllMcpTokensForUser(prisma, id);

    invalidateUserCache(id);
  });
}

export async function unbanUserAction(userId: string): Promise<ActionResult> {
  return runAction("unbanUserAction", async () => {
    await requireAdmin();
    const id = userIdSchema.parse(userId);

    await unbanUser(prisma, id);

    invalidateUserCache(id);
  });
}

export async function revokeUserSessionAction(
  userId: string,
  sessionId: string,
): Promise<ActionResult> {
  return runAction("revokeUserSessionAction", async () => {
    await requireAdmin();
    assertPocOff();
    const id = userIdSchema.parse(userId);
    const sid = authSessionIdSchema.parse(sessionId);

    // The client only knows the session id; the token stays on the server.
    const session = await prisma.session.findFirst({
      where: { id: sid, userId: id },
      select: { token: true },
    });
    if (!session) {
      throw new UserError("Sessione non trovata");
    }

    const requestHeaders = await headers();
    await callAdminApi(() =>
      auth.api.revokeUserSession({
        headers: requestHeaders,
        body: { sessionToken: session.token },
      }),
    );

    invalidateUserCache(id);
  });
}

export async function revokeUserSessionsAction(
  userId: string,
): Promise<ActionResult> {
  return runAction("revokeUserSessionsAction", async () => {
    await requireAdmin();
    assertPocOff();
    const id = userIdSchema.parse(userId);
    await loadTarget(id);

    const requestHeaders = await headers();
    await callAdminApi(() =>
      auth.api.revokeUserSessions({
        headers: requestHeaders,
        body: { userId: id },
      }),
    );

    invalidateUserCache(id);
  });
}
