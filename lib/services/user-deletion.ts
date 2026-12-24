import { or } from "@prisma/orm-postgres/orm-client";
import type { Database, DbExecutor } from "@/lib/db";
import { countRows } from "@/lib/db-query";
import { POSITION_OWNER_ACTORS } from "@/lib/services/position-owner";
import { UserError } from "@/lib/services/user-error";
import { assertKeepsActiveAdmin, assertNotSelf } from "@/lib/services/users";

type Db = DbExecutor;

export type UserDeletionSummary = {
  interviewRefs: {
    phaseInterviewers: number;
    sessionInterviewers: number;
    sessionFeedbacks: number;
  };
  transferableRefs: {
    ownedPositions: number;
    positions: number;
    candidates: number;
    exercises: number;
    questions: number;
    evaluations: number;
  };
  totalInterviewRefs: number;
  totalTransferableRefs: number;
};

export type DeleteUserInput = {
  actorId: string;
  targetId: string;
  reassignToUserId?: string | null;
};

export type DeleteUserResult = {
  deletedUserId: string;
  reassignedToUserId: string | null;
  reassignedPositionIds: string[];
};

export const DELETE_SELF_MESSAGE = "Non puoi eliminare il tuo account";
export const USER_NOT_FOUND_MESSAGE = "Utente non trovato";
export const INTERVIEW_REFS_MESSAGE =
  "L'utente partecipa a fasi, sessioni o riscontri di colloquio: usa Blocca utente invece di eliminarlo";
export const RECIPIENT_REQUIRED_MESSAGE =
  "Seleziona un utente attivo a cui trasferire i dati prima di eliminare";
export const RECIPIENT_SELF_MESSAGE =
  "Non puoi trasferire i dati allo stesso utente da eliminare";
export const RECIPIENT_UNAVAILABLE_MESSAGE =
  "L'utente destinatario non è disponibile";
export const RECIPIENT_OWNER_REQUIRED_MESSAGE =
  "Il destinatario deve essere un Responsabile o un Amministratore per ricevere le posizioni";

/** Counts every record blocking deletion or requiring reassignment. */
export async function readUserDeletionSummary(
  db: Db,
  userId: string,
): Promise<UserDeletionSummary> {
  const [
    phaseInterviewers,
    sessionInterviewers,
    sessionFeedbacks,
    ownedPositions,
    positions,
    candidates,
    exercises,
    questions,
    evaluations,
  ] = await Promise.all([
    countRows(db.orm.public.PhasePreparationInterviewer.where({ userId })),
    countRows(db.orm.public.SessionInterviewer.where({ userId })),
    countRows(db.orm.public.SessionFeedback.where({ interviewerId: userId })),
    countRows(db.orm.public.Position.where({ ownerId: userId })),
    countRows(db.orm.public.Position.where({ createdBy: userId })),
    countRows(db.orm.public.Candidate.where({ createdBy: userId })),
    countRows(db.orm.public.Exercise.where({ createdBy: userId })),
    countRows(db.orm.public.Question.where({ createdBy: userId })),
    countRows(db.orm.public.Evaluation.where({ createdBy: userId })),
  ]);

  const totalInterviewRefs =
    phaseInterviewers + sessionInterviewers + sessionFeedbacks;
  const totalTransferableRefs =
    ownedPositions +
    positions +
    candidates +
    exercises +
    questions +
    evaluations;

  return {
    interviewRefs: {
      phaseInterviewers,
      sessionInterviewers,
      sessionFeedbacks,
    },
    transferableRefs: {
      ownedPositions,
      positions,
      candidates,
      exercises,
      questions,
      evaluations,
    },
    totalInterviewRefs,
    totalTransferableRefs,
  };
}

/**
 * Deletes a user safely in one transaction: refuses self-deletion, the last
 * active admin, or any interview participant; reassigns all owned/authored
 * records (and nullable audit attributions) before deleting when data exist.
 */
export async function deleteUser(
  db: Database,
  input: DeleteUserInput,
): Promise<DeleteUserResult> {
  assertNotSelf(input.actorId, input.targetId, DELETE_SELF_MESSAGE);

  return db.transaction(async (tx) => {
    const target = await tx.orm.public.User.where({ id: input.targetId })
      .select("id", "actor", "banned")
      .first();
    if (!target) {
      throw new UserError(USER_NOT_FOUND_MESSAGE);
    }

    await assertKeepsActiveAdmin(tx, target);

    const summary = await readUserDeletionSummary(tx, input.targetId);
    if (summary.totalInterviewRefs > 0) {
      throw new UserError(INTERVIEW_REFS_MESSAGE);
    }

    const recipientId = input.reassignToUserId?.trim() || null;
    let reassignedToUserId: string | null = null;
    let reassignedPositionIds: string[] = [];

    if (summary.totalTransferableRefs > 0) {
      if (!recipientId) {
        throw new UserError(RECIPIENT_REQUIRED_MESSAGE);
      }
      if (recipientId === input.targetId) {
        throw new UserError(RECIPIENT_SELF_MESSAGE);
      }

      const recipient = await tx.orm.public.User.where({ id: recipientId })
        .select("id", "actor", "banned")
        .first();
      if (!recipient || recipient.banned) {
        throw new UserError(RECIPIENT_UNAVAILABLE_MESSAGE);
      }
      if (
        summary.transferableRefs.ownedPositions > 0 &&
        !POSITION_OWNER_ACTORS.includes(recipient.actor)
      ) {
        throw new UserError(RECIPIENT_OWNER_REQUIRED_MESSAGE);
      }

      if (
        summary.transferableRefs.ownedPositions > 0 ||
        summary.transferableRefs.positions > 0
      ) {
        const positionRows = await tx.orm.public.Position.where((p) =>
          or(p.ownerId.eq(input.targetId), p.createdBy.eq(input.targetId)),
        )
          .select("id")
          .all();
        reassignedPositionIds = positionRows.map((row) => row.id);
      }

      if (summary.transferableRefs.ownedPositions > 0) {
        await tx.orm.public.Position.where({
          ownerId: input.targetId,
        }).updateAndCount({ ownerId: recipient.id });
      }
      if (summary.transferableRefs.positions > 0) {
        await tx.orm.public.Position.where({
          createdBy: input.targetId,
        }).updateAndCount({ createdBy: recipient.id });
      }
      if (summary.transferableRefs.candidates > 0) {
        await tx.orm.public.Candidate.where({
          createdBy: input.targetId,
        }).updateAndCount({ createdBy: recipient.id });
      }
      if (summary.transferableRefs.exercises > 0) {
        await tx.orm.public.Exercise.where({
          createdBy: input.targetId,
        }).updateAndCount({ createdBy: recipient.id });
      }
      if (summary.transferableRefs.questions > 0) {
        await tx.orm.public.Question.where({
          createdBy: input.targetId,
        }).updateAndCount({ createdBy: recipient.id });
      }
      if (summary.transferableRefs.evaluations > 0) {
        await tx.orm.public.Evaluation.where({
          createdBy: input.targetId,
        }).updateAndCount({ createdBy: recipient.id });
      }

      await tx.orm.public.Application.where({
        triagedBy: input.targetId,
      }).updateAndCount({ triagedBy: recipient.id });
      await tx.orm.public.Application.where({
        decidedBy: input.targetId,
      }).updateAndCount({ decidedBy: recipient.id });
      await tx.orm.public.ApplicationPhase.where({
        decidedBy: input.targetId,
      }).updateAndCount({ decidedBy: recipient.id });
      await tx.orm.public.PhaseSession.where({
        createdBy: input.targetId,
      }).updateAndCount({ createdBy: recipient.id });

      reassignedToUserId = recipient.id;
    }

    await tx.orm.public.User.where({ id: input.targetId }).deleteFirst();

    return {
      deletedUserId: input.targetId,
      reassignedToUserId,
      reassignedPositionIds,
    };
  });
}
