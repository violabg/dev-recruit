/**
 * A phase holds one active session at most, whoever plans it or brings it
 * back: the responsible, an admin correction or the undo of one. Domain logic
 * only: no Next.js import.
 */

import type { Prisma, PrismaClient } from "@/lib/prisma/client";
import { ACTIVE_SESSION_STATUSES } from "@/lib/schemas/session";
import { UserError } from "./user-error";

export const isActiveSessionStatus = (status: unknown): boolean =>
  (ACTIVE_SESSION_STATUSES as readonly unknown[]).includes(status);

/** Refuses when the phase has an active session other than `sessionId` */
export async function assertNoActiveSession(
  client: PrismaClient | Prisma.TransactionClient,
  applicationPhaseId: string,
  sessionId?: string,
): Promise<void> {
  const active = await client.phaseSession.count({
    where: {
      applicationPhaseId,
      id: { not: sessionId },
      status: { in: [...ACTIVE_SESSION_STATUSES] },
    },
  });
  if (active > 0) throw new UserError("La fase ha già una sessione attiva");
}
