/**
 * Position owner
 *
 * The responsible of a position decides triage, advance/stop and the final
 * decision, so it is a Responsabile or an Amministratore, never an
 * Intervistatore. Domain logic only: no Next.js import.
 */

import type { DbExecutor } from "@/lib/db";
import type { ActorType } from "@/lib/db-types";
import { UserError } from "./user-error";

/** Actors that can be the responsible of a position. */
export const POSITION_OWNER_ACTORS: readonly ActorType[] = ["owner", "admin"];

export const INVALID_OWNER_MESSAGE =
  "Il responsabile della posizione deve essere un Responsabile o un Amministratore";

/** Refuses a missing, banned or interviewer-only user as position responsible. */
export async function assertPositionOwnerEligible(
  db: DbExecutor,
  userId: string,
): Promise<void> {
  const user = await db.orm.public.User.where({ id: userId })
    .select("actor", "banned")
    .first();

  if (!user || user.banned || !POSITION_OWNER_ACTORS.includes(user.actor)) {
    throw new UserError(INVALID_OWNER_MESSAGE);
  }
}
