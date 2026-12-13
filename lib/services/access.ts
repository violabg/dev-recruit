/**
 * Access
 *
 * Who may write what, decided from the user's actor and their relation to the
 * position, the phase or the session. Every service that writes selection
 * data calls one of these guards before any write, so the dashboard and MCP
 * get the same answer. Domain logic only: no Next.js import.
 *
 * - organize: the position's responsible or an admin (position, path,
 *   default interviewers, official practical info, session planning).
 * - prepare a phase: responsible, the phase's default interviewers, admin.
 * - session member: responsible, the session's panel, admin (personal
 *   questions, "no-show").
 * - conduct a session: the panel, admin.
 * - admin only: permanent deletions and edits of shared presets and
 *   reference data.
 */

import type { ActorType, Prisma, PrismaClient } from "@/lib/prisma/client";
import type { Actor } from "./actor";
import { findOrThrow } from "./find-or-throw";
import { UserError } from "./user-error";

type Db = Prisma.TransactionClient | PrismaClient;

const SESSION_EXPIRED_MESSAGE =
  "Sessione scaduta. Accedi di nuovo per continuare.";

export const ORGANIZER_MESSAGE =
  "Solo il responsabile della posizione o un amministratore può farlo";
export const PHASE_PREPARER_MESSAGE =
  "Solo il responsabile, gli intervistatori predefiniti della fase o un amministratore possono prepararla";
export const SESSION_MEMBER_MESSAGE =
  "Solo il responsabile, gli intervistatori della sessione o un amministratore possono farlo";
export const CONDUCTOR_MESSAGE =
  "Solo gli intervistatori della sessione o un amministratore possono farlo";
export const ADMIN_MESSAGE = "Operazione riservata agli amministratori";

/**
 * The enabled user behind the actor, with their actor type. Like
 * assertActorEnabled, it refuses a missing, unverified or banned user, so a
 * guard of this file is enough on its own.
 */
async function userOf(db: Db, actor: Actor): Promise<ActorType> {
  const user = await db.user.findUnique({
    where: { id: actor.userId },
    select: { actor: true, emailVerified: true, banned: true },
  });
  if (!user || !user.emailVerified || user.banned) {
    throw new UserError(SESSION_EXPIRED_MESSAGE);
  }
  return user.actor;
}

function allow(granted: boolean, message: string): void {
  if (!granted) throw new UserError(message);
}

async function ownerOf(db: Db, positionId: string): Promise<string> {
  const position = await findOrThrow(
    db.position.findUnique({
      where: { id: positionId },
      select: { ownerId: true },
    }),
    "Posizione non trovata",
  );
  return position.ownerId;
}

export async function assertAdmin(db: Db, actor: Actor): Promise<void> {
  allow((await userOf(db, actor)) === "admin", ADMIN_MESSAGE);
}

/** The position's responsible or an admin. */
export async function assertOrganizer(
  db: Db,
  actor: Actor,
  positionId: string,
): Promise<void> {
  const type = await userOf(db, actor);
  allow(
    type === "admin" || (await ownerOf(db, positionId)) === actor.userId,
    ORGANIZER_MESSAGE,
  );
}

/** The responsible of the phase's position, its default interviewers, an admin. */
export async function assertPhasePreparer(
  db: Db,
  actor: Actor,
  positionPhaseId: string,
): Promise<void> {
  const type = await userOf(db, actor);
  const phase = await findOrThrow(
    db.positionPhase.findUnique({
      where: { id: positionPhaseId },
      select: {
        position: { select: { ownerId: true } },
        preparation: { select: { interviewers: { select: { userId: true } } } },
      },
    }),
    "Fase non trovata",
  );
  allow(
    type === "admin" ||
      phase.position.ownerId === actor.userId ||
      (phase.preparation?.interviewers ?? []).some(
        (interviewer) => interviewer.userId === actor.userId,
      ),
    PHASE_PREPARER_MESSAGE,
  );
}

/**
 * The exercise of a phase: as its phase's preparation. An exercise in the
 * library (no phase) is the position's: the responsible or an admin.
 */
export async function assertExerciseEditor(
  db: Db,
  actor: Actor,
  exercise: { positionId: string; positionPhaseId: string | null },
): Promise<void> {
  if (exercise.positionPhaseId) {
    await assertPhasePreparer(db, actor, exercise.positionPhaseId);
  } else {
    await assertOrganizer(db, actor, exercise.positionId);
  }
}

type SessionAccess = { positionId: string; interviewerIds: string[] };

/** The responsible, the session's panel, an admin. */
export async function assertSessionMember(
  db: Db,
  actor: Actor,
  session: SessionAccess,
): Promise<void> {
  const type = await userOf(db, actor);
  allow(
    type === "admin" ||
      session.interviewerIds.includes(actor.userId) ||
      (await ownerOf(db, session.positionId)) === actor.userId,
    SESSION_MEMBER_MESSAGE,
  );
}

/** The session's panel or an admin: the responsible only when on the panel. */
export async function assertConductor(
  db: Db,
  actor: Actor,
  session: SessionAccess,
): Promise<void> {
  const type = await userOf(db, actor);
  allow(
    type === "admin" || session.interviewerIds.includes(actor.userId),
    CONDUCTOR_MESSAGE,
  );
}
