import type { ActorType } from "@/lib/db-types";
import { UserError } from "./user-error";

/**
 * Refuses an interviewer where only a position's responsible or an admin
 * works: candidates, applications, positions.
 */
export function refuseInterviewer(user: { actor: ActorType }): void {
  if (user.actor === "interviewer") {
    throw new UserError("Accesso non disponibile");
  }
}
