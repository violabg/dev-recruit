/**
 * History reads
 *
 * The admin's corrections the position's responsible has not marked as seen
 * (shown in Le mie azioni), the admin's list of corrections and a position's
 * transfers. Uncached: the pages that show them read the request.
 */

import prisma from "@/lib/prisma";

export type CorrectionNotice = {
  id: string;
  action: string;
  entity: string;
  applicationId: string;
  positionId: string;
  positionTitle: string;
  candidateName: string;
  authorName: string;
  reason: string;
  createdAt: Date;
};

/** The unseen corrections of the applications of the user's positions, newest first */
export async function getCorrectionNotices(
  userId: string,
): Promise<CorrectionNotice[]> {
  const positions = await prisma.position.findMany({
    where: { ownerId: userId },
    select: { id: true, title: true },
  });
  const entries = await prisma.adminCorrection.findMany({
    where: {
      positionId: { in: positions.map((position) => position.id) },
      applicationId: { not: null },
      seenAt: null,
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      action: true,
      entity: true,
      applicationId: true,
      positionId: true,
      authorName: true,
      reason: true,
      createdAt: true,
    },
  });
  const applications = await prisma.application.findMany({
    where: { id: { in: entries.map((entry) => entry.applicationId!) } },
    select: { id: true, candidate: { select: { firstName: true, lastName: true } } },
  });

  const positionById = new Map(positions.map((position) => [position.id, position.title]));
  const candidateByAppId = new Map(
    applications.map((application) => [application.id, application.candidate]),
  );

  return entries.map((entry) => {
    const candidate = candidateByAppId.get(entry.applicationId!);
    return {
      id: entry.id,
      action: entry.action,
      entity: entry.entity,
      applicationId: entry.applicationId!,
      positionId: entry.positionId!,
      positionTitle: positionById.get(entry.positionId!)!,
      candidateName: candidate ? `${candidate.firstName} ${candidate.lastName}` : "",
      authorName: entry.authorName,
      reason: entry.reason,
      createdAt: entry.createdAt,
    };
  });
}

export type CorrectionRow = {
  id: string;
  action: string;
  entity: string;
  entityId: string;
  positionId: string | null;
  applicationId: string | null;
  authorName: string;
  reason: string;
  createdAt: Date;
  undoOfId: string | null;
  undoneById: string | null;
  before: unknown;
  after: unknown;
};

/** Every correction, newest first, each with the undo that cancelled it */
export async function getCorrections(limit = 200): Promise<CorrectionRow[]> {
  const entries = await prisma.adminCorrection.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
  });
  const undos = await prisma.adminCorrection.findMany({
    where: { undoOfId: { in: entries.map((entry) => entry.id) } },
    select: { id: true, undoOfId: true },
  });
  return entries.map((entry) => ({
    id: entry.id,
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId,
    positionId: entry.positionId,
    applicationId: entry.applicationId,
    authorName: entry.authorName,
    reason: entry.reason,
    createdAt: entry.createdAt,
    undoOfId: entry.undoOfId,
    undoneById: undos.find((undo) => undo.undoOfId === entry.id)?.id ?? null,
    before: entry.before,
    after: entry.after,
  }));
}

export type PositionTransferRow = {
  id: string;
  fromName: string;
  toName: string;
  authorName: string;
  createdAt: Date;
};

/** The changes of a position's responsible, newest first */
export async function getPositionTransfers(
  positionId: string,
): Promise<PositionTransferRow[]> {
  return prisma.positionTransfer.findMany({
    where: { positionId },
    orderBy: { createdAt: "desc" },
    select: { id: true, fromName: true, toName: true, authorName: true, createdAt: true },
  });
}
