"use server";

import { auth } from "@/lib/auth";
import { requireAdmin, requireSignedInAdmin } from "@/lib/auth-server";
import { isPocMode } from "@/lib/poc";
import prisma from "@/lib/prisma";
import {
  actorTypeSchema,
  authSessionIdSchema,
  banUserSchema,
  deleteUserSchema,
  provisionDirectoryUserSchema,
  userIdSchema,
  type ActorTypeValue,
  type BanUserFormData,
  type DeleteUserFormData,
  type ProvisionDirectoryUserFormData,
} from "@/lib/schemas/user";
import { ensureMicrosoftDirectoryUser } from "@/lib/services/microsoft-directory";
import { deleteUser } from "@/lib/services/user-deletion";
import {
  assertKeepsActiveAdmin,
  assertNotSelf,
  banUser,
  callAdminApi,
  setUserActor,
  unbanUser,
} from "@/lib/services/users";
import type { ActionResult } from "@/lib/utils/action-result";
import {
  invalidateUserCache,
  invalidateUserDeletionCache,
} from "@/lib/utils/cache-utils";
import { headers } from "next/headers";
import { runAction, UserError } from "./run-action";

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

function assertPocOff(): void {
  if (isPocMode()) {
    throw new UserError(POC_MODE_MESSAGE);
  }
}

export async function provisionDirectoryUserAction(
  values: ProvisionDirectoryUserFormData,
): Promise<ActionResult<{ userId: string }>> {
  return runAction("provisionDirectoryUserAction", async () => {
    const admin = await requireSignedInAdmin();
    const payload = provisionDirectoryUserSchema.parse(values);

    const { userId } = await ensureMicrosoftDirectoryUser(prisma, payload.oid);
    const target = await loadTarget(userId);

    if (target.actor !== payload.actor) {
      assertNotSelf(admin.id, userId, "Non puoi cambiare il tuo attore");
      if (payload.actor !== "admin") {
        await assertKeepsActiveAdmin(prisma, target);
      }
      await setUserActor(prisma, userId, payload.actor);
    }

    invalidateUserCache();
    return { userId };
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

    invalidateUserCache();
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

    await banUser(prisma, id, payload.reason);

    invalidateUserCache();
  });
}

export async function unbanUserAction(userId: string): Promise<ActionResult> {
  return runAction("unbanUserAction", async () => {
    await requireAdmin();
    const id = userIdSchema.parse(userId);

    await unbanUser(prisma, id);

    invalidateUserCache();
  });
}

export async function deleteUserAction(
  userId: string,
  values?: DeleteUserFormData,
): Promise<
  ActionResult<{ deletedUserId: string; reassignedToUserId: string | null }>
> {
  return runAction("deleteUserAction", async () => {
    const admin = await requireSignedInAdmin();
    const id = userIdSchema.parse(userId);
    const payload = deleteUserSchema.parse(values ?? {});

    const result = await deleteUser(prisma, {
      actorId: admin.id,
      targetId: id,
      reassignToUserId: payload.reassignToUserId,
    });

    invalidateUserDeletionCache({
      reassigned: result.reassignedToUserId !== null,
      positionIds: result.reassignedPositionIds,
    });

    return {
      deletedUserId: result.deletedUserId,
      reassignedToUserId: result.reassignedToUserId,
    };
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

    invalidateUserCache();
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

    invalidateUserCache();
  });
}
