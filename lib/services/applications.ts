/**
 * Applications
 *
 * Triage, the application's stage, "Aggiungi a un'altra posizione", the
 * practical information and the association of existing candidates with a
 * position.
 * Domain logic only: no Next.js import and no cache call. It throws UserError
 * for expected failures; the callers invalidate the cache.
 */

import prisma from "@/lib/prisma";
import type { Prisma, PrismaClient } from "@/lib/prisma/client";
import {
  practicalInfoSchema,
  type AddApplicationToPositionInput,
  type ApplicationStage,
  type TriageApplicationInput,
  type PracticalInfo,
  type UpdatePracticalInfoInput,
} from "@/lib/schemas";
import { CLOSED_STAGES } from "@/lib/utils/application-stage";
import type { Actor } from "./actor";
import { enterPhase } from "./application-phases";
import { findOrThrow } from "./find-or-throw";
import { UserError } from "./user-error";
import { assertOrganizer } from "./access";

export const APPLICATION_NOT_FOUND_MESSAGE = "Candidatura non trovata";

export type DbClient = PrismaClient | Prisma.TransactionClient;

export type ApplicationRef = {
  applicationId: string;
  candidateId: string;
  positionId: string;
};

/**
 * The responsible of the position is the only user who triages, gives
 * advance/stop and records the final decision (one of the three checks).
 */
export async function assertPositionOwner(
  client: DbClient,
  positionId: string,
  userId: string,
): Promise<void> {
  const position = await findOrThrow(
    client.position.findUnique({
      where: { id: positionId },
      select: { ownerId: true },
    }),
    "Posizione non trovata",
  );

  if (position.ownerId !== userId) {
    throw new UserError("Solo il responsabile della posizione può decidere");
  }
}

/** The ids every write returns, for the caller's cache invalidation */
export const toApplicationRef = (row: {
  id: string;
  candidateId: string;
  positionId: string;
}): ApplicationRef => ({
  applicationId: row.id,
  candidateId: row.candidateId,
  positionId: row.positionId,
});

/** An application with its stage, or "Candidatura non trovata" */
export function findApplicationOrThrow(client: DbClient, applicationId: string) {
  return findOrThrow(
    client.application.findUnique({
      where: { id: applicationId },
      select: { id: true, candidateId: true, positionId: true, stage: true },
    }),
    APPLICATION_NOT_FOUND_MESSAGE,
  );
}

/**
 * An application the actor may decide on: it exists and the actor is the
 * responsible of its position.
 */
export async function loadOwnedApplication(
  client: DbClient,
  applicationId: string,
  actor: Actor,
) {
  const application = await findApplicationOrThrow(client, applicationId);
  await assertPositionOwner(client, application.positionId, actor.userId);
  return application;
}

/** Writes the stage and its change time only when the stage actually changes */
export async function setApplicationStage(
  client: DbClient,
  applicationId: string,
  stage: ApplicationStage,
): Promise<ApplicationRef & { stage: ApplicationStage; changed: boolean }> {
  const application = await findApplicationOrThrow(client, applicationId);
  const base = toApplicationRef(application);

  if (application.stage === stage) {
    return { ...base, stage, changed: false };
  }

  await client.application.update({
    where: { id: application.id },
    data: { stage, stageChangedAt: new Date() },
  });

  return { ...base, stage, changed: true };
}

/**
 * Triage: in selezione enters the first phase of the path, scartato closes
 * the application with a reason and an optional note.
 */
export async function triageApplication(
  actor: Actor,
  input: TriageApplicationInput,
): Promise<
  ApplicationRef & {
    stage: ApplicationStage;
    applicationPhaseId: string | null;
  }
> {
  return prisma.$transaction(async (tx) => {
    const application = await loadOwnedApplication(
      tx,
      input.applicationId,
      actor,
    );
    const ref = toApplicationRef(application);

    if (application.stage !== "triage") {
      throw new UserError("La candidatura non è in triage");
    }

    if (input.outcome === "in_selection") {
      const firstPhase = await findOrThrow(
        tx.positionPhase.findFirst({
          where: { positionId: application.positionId },
          orderBy: { order: "asc" },
          select: { id: true },
        }),
        "La posizione non ha fasi: aggiungine una",
      );

      const { applicationPhaseId } = await enterPhase(
        tx,
        application.id,
        firstPhase.id,
      );

      await tx.application.update({
        where: { id: application.id },
        data: {
          stage: "in_phases",
          stageChangedAt: new Date(),
          triagedAt: new Date(),
          triagedBy: actor.userId,
          triageNote: input.note ?? null,
        },
      });

      return { ...ref, stage: "in_phases", applicationPhaseId };
    }

    const reason = await tx.reason.findUnique({
      where: { id: input.reasonId },
      select: { id: true, isActive: true },
    });

    if (!reason || !reason.isActive) {
      throw new UserError("Motivo non valido");
    }

    await tx.application.update({
      where: { id: application.id },
      data: {
        stage: "rejected",
        stageChangedAt: new Date(),
        triageReasonId: reason.id,
        triageNote: input.note ?? null,
        triagedAt: new Date(),
        triagedBy: actor.userId,
      },
    });

    return { ...ref, stage: "rejected", applicationPhaseId: null };
  });
}

/**
 * "Aggiungi a un'altra posizione": from a stopped or scartato application, a
 * new application of the same candidate starts in triage. Nothing is copied
 * and the old application stays as it is.
 */
export async function addApplicationToPosition(
  actor: Actor,
  input: AddApplicationToPositionInput,
): Promise<ApplicationRef> {
  void actor;

  const source = await findApplicationOrThrow(prisma, input.applicationId);

  if (source.stage !== "rejected") {
    const stopped = await prisma.applicationPhase.count({
      where: { applicationId: source.id, status: "stopped" },
    });
    if (stopped === 0) {
      throw new UserError(
        "Si può aggiungere a un'altra posizione solo da una candidatura fermata o scartata",
      );
    }
  }

  const target = await prisma.position.findUnique({
    where: { id: input.positionId },
    select: { id: true, status: true },
  });

  if (!target || target.status === "closed") {
    throw new UserError("Posizione non disponibile");
  }

  const existing = await prisma.application.findUnique({
    where: {
      candidateId_positionId: {
        candidateId: source.candidateId,
        positionId: target.id,
      },
    },
    select: { id: true },
  });

  if (existing) {
    throw new UserError("Il candidato è già candidato per questa posizione");
  }

  const created = await prisma.application.create({
    data: {
      candidateId: source.candidateId,
      positionId: target.id,
      stage: "triage",
    },
    select: { id: true },
  });

  return {
    applicationId: created.id,
    candidateId: source.candidateId,
    positionId: target.id,
  };
}

export type AddCandidatesToPositionResult = {
  created: ApplicationRef[];
  skipped: string[];
};

/**
 * Associate existing candidates with a position: a candidate without an
 * application on that position gets a triage application. Existing
 * applications, of any stage, are skipped. Must run inside a transaction: a
 * refusal changes nothing.
 */
export async function addCandidatesToPosition(
  tx: Prisma.TransactionClient,
  input: { positionId: string; candidateIds: string[] },
): Promise<AddCandidatesToPositionResult> {
  const ids = [...new Set(input.candidateIds)];

  const position = await findOrThrow(
    tx.position.findUnique({
      where: { id: input.positionId },
      select: { id: true },
    }),
    "Posizione non trovata",
  );

  const candidates = await tx.candidate.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      applications: { select: { positionId: true } },
    },
  });

  if (candidates.length !== ids.length) {
    throw new UserError("Uno o più candidati selezionati non esistono");
  }

  const byId = new Map(candidates.map((candidate) => [candidate.id, candidate]));
  const result: AddCandidatesToPositionResult = { created: [], skipped: [] };

  for (const candidateId of ids) {
    const candidate = byId.get(candidateId)!;

    if (
      candidate.applications.some(
        (application) => application.positionId === input.positionId,
      )
    ) {
      result.skipped.push(candidateId);
      continue;
    }

    const created = await tx.application.create({
      data: {
        candidateId,
        positionId: input.positionId,
        stage: "triage",
      },
      select: { id: true },
    });

    result.created.push({
      applicationId: created.id,
      candidateId,
      positionId: input.positionId,
    });
  }

  return result;
}

/** The responsible edits the practical information of the application. */
export async function updateApplicationPracticalInfo(
  actor: Actor,
  input: UpdatePracticalInfoInput,
): Promise<ApplicationRef> {
  const practicalInfo = practicalInfoSchema.parse(input.practicalInfo);

  const application = await findApplicationOrThrow(prisma, input.applicationId);
  await assertOrganizer(prisma, actor, application.positionId);

  await prisma.application.update({
    where: { id: application.id },
    data: { practicalInfo },
  });

  return toApplicationRef(application);
}

export const IMPORT_NOT_FOUND_MESSAGE =
  "Riscontro inviato non trovato per questa candidatura";
export const IMPORT_NO_VALUE_MESSAGE = "Il riscontro non indica questo valore";

/**
 * The responsible (or an admin) imports one practical value an interviewer
 * reported in a sent feedback of this application into the official values;
 * the other official values stay as they are.
 */
export async function importPracticalInfoValue(
  db: DbClient,
  actor: Actor,
  input: { applicationId: string; feedbackId: string; field: keyof PracticalInfo },
): Promise<ApplicationRef> {
  const application = await findOrThrow(
    db.application.findUnique({
      where: { id: input.applicationId },
      select: { id: true, candidateId: true, positionId: true, practicalInfo: true },
    }),
    APPLICATION_NOT_FOUND_MESSAGE,
  );
  await assertOrganizer(db, actor, application.positionId);

  const feedback = await findOrThrow(
    db.sessionFeedback.findFirst({
      where: {
        id: input.feedbackId,
        status: "submitted",
        session: { applicationPhase: { applicationId: application.id } },
      },
      select: { practicalInfo: true },
    }),
    IMPORT_NOT_FOUND_MESSAGE,
  );
  const value = (feedback.practicalInfo as PracticalInfo | null)?.[input.field];
  if (value === undefined || value === null) {
    throw new UserError(IMPORT_NO_VALUE_MESSAGE);
  }

  await db.application.update({
    where: { id: application.id },
    data: {
      practicalInfo: {
        ...(application.practicalInfo as PracticalInfo | null),
        [input.field]: value,
      },
    },
  });
  return toApplicationRef(application);
}

export function isApplicationClosed(stage: ApplicationStage): boolean {
  return CLOSED_STAGES.includes(stage);
}

/**
 * Names of the responsibles, other than the user, of the given positions: the
 * people a new triage application goes to ("Le mie azioni" shows triage only
 * to the responsible).
 */
export async function otherResponsibleNames(
  client: DbClient,
  positionIds: string[],
  userId: string,
): Promise<string[]> {
  if (positionIds.length === 0) return [];

  const positions = await client.position.findMany({
    where: { id: { in: positionIds }, ownerId: { not: userId } },
    select: { owner: { select: { name: true } } },
  });

  return [...new Set(positions.map((position) => position.owner.name))];
}
