/**
 * POC identity
 *
 * Who the app acts as: the signed-in user, or the user chosen in the header
 * selector while the POC flag is on. The session is the gate: the cookie only
 * picks who the app acts as, and the signed-in user is the fallback of a
 * missing or banned selection. Domain only: no Next.js import.
 */

import type { DbExecutor } from "@/lib/db";
import type { ActorType } from "@/lib/db-types";

export type PocUser = {
  id: string;
  name: string;
  email: string;
  actor: ActorType;
  role: string;
  banned: boolean;
  emailVerified: boolean;
  image: string | null;
};

export const POC_USER_FIELDS = [
  "id",
  "name",
  "email",
  "actor",
  "role",
  "banned",
  "emailVerified",
  "image",
] as const;

/**
 * Returns the user of `cookieUserId` when it exists and is not banned;
 * otherwise the signed-in user passed as `fallback`. Never throws for a
 * missing user, so a stale cookie can never take the session away.
 */
export async function resolvePocUser(
  client: DbExecutor,
  cookieUserId: string | undefined,
  fallback: PocUser,
): Promise<PocUser> {
  if (fallback.actor !== "admin" || !cookieUserId) {
    return fallback;
  }

  const user = await client.orm.public.User.where({ id: cookieUserId })
    .select(...POC_USER_FIELDS)
    .first();

  if (!user || user.banned) {
    return fallback;
  }

  return user;
}
