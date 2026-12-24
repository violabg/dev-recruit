/**
 * Candidate notice
 *
 * Whether the candidate was told how their application ended. The app sends
 * no email: the responsible (or an admin) writes it and marks it here. A
 * notice counts for the closure it follows: one older than the last stage
 * change is no longer valid. Domain logic only: no Next.js import.
 */

import { db } from "@/lib/db";
import { assertOrganizer } from "./access";
import type { Actor } from "./actor";
import { isApplicationClosed } from "./applications";
import { findOrThrow } from "./find-or-throw";
import { UserError } from "./user-error";

/** Marks the candidate as told about the outcome, or takes the mark back. */
export async function setCandidateNotified(
  actor: Actor,
  input: { applicationId: string; notified: boolean },
): Promise<{ candidateId: string }> {
  const application = await findOrThrow(
    db.orm.public.Application.where({ id: input.applicationId })
      .select("candidateId", "positionId", "stage")
      .first(),
    "Candidatura non trovata",
  );
  await assertOrganizer(db, actor, application.positionId);
  if (!isApplicationClosed(application.stage)) {
    throw new UserError("La candidatura è ancora aperta: non c'è un esito da comunicare");
  }

  await db.orm.public.Application.where({
    id: input.applicationId,
  }).updateFirst({ candidateNotifiedAt: input.notified ? new Date() : null });
  return { candidateId: application.candidateId };
}
