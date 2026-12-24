/**
 * Actor
 *
 * The caller passes the session user explicitly. Services check account
 * status and the permissions required for the operation.
 */

import type { Prisma, PrismaClient } from "@/lib/prisma/client";
import { UserError } from "./user-error";

export type ActorRole = "user" | "admin";

export interface Actor {
  readonly userId: string;
  readonly role: ActorRole;
}

const SESSION_EXPIRED_MESSAGE =
  "Sessione scaduta. Accedi di nuovo per continuare.";

/** Actor of a user row: any role other than 'admin' is 'user'. */
export function toActor(user: { id: string; role?: string | null }): Actor {
  return { userId: user.id, role: user.role === "admin" ? "admin" : "user" };
}

/**
 * Refuses a missing, unverified or banned user. It never checks ownership or
 * role: any enabled user may run a selection-data operation.
 */
export async function assertActorEnabled(
  db: Prisma.TransactionClient | PrismaClient,
  actor: Actor,
): Promise<void> {
  const user = await db.user.findUnique({
    where: { id: actor.userId },
    select: { emailVerified: true, banned: true },
  });

  if (!user || !user.emailVerified || user.banned) {
    throw new UserError(SESSION_EXPIRED_MESSAGE);
  }
}
