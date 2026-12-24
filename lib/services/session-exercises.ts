/**
 * Exercise attempt of a session
 *
 * One exercise attempt per session, created by the first "Apri esercizio" and reused by
 * the whole panel. The token is valid only while its session is in progress.
 * Domain logic only: no Next.js import and no cache call.
 */

import { db, type DbTransaction } from "@/lib/db";
import type { JsonValue } from "@/lib/db-types";
import type { SessionIdInput } from "@/lib/schemas";
import { EXERCISE_INACTIVE_MESSAGE } from "@/lib/utils/exercise-attempt-utils";
import { generateExerciseAttemptToken } from "@/lib/utils/token";
import type { Actor } from "./actor";
import {
  toApplicationRef,
  type ApplicationRef,
  type DbClient,
} from "./applications";
import { findOrThrow } from "./find-or-throw";
import { UserError } from "./user-error";
import { assertConductor } from "./access";

/**
 * Opens the exercise attempt of the session, or returns the same one on a second press.
 * Only the session's panel or an admin opens it, while the session is in progress.
 */
export async function openSessionExercise(
  actor: Actor,
  input: SessionIdInput,
): Promise<
  ApplicationRef & {
    sessionId: string;
    exerciseAttemptId: string;
    token: string;
    created: boolean;
  }
> {
  const session = await findOrThrow(
    db.orm.public.PhaseSession.where({ id: input.sessionId })
      .select("id", "status")
      .include("interviewers", (s) => s.select("userId"))
      .include("applicationPhase", (p) =>
        p
          .select("positionPhaseId")
          .include("application", (a) =>
            a.select("id", "candidateId", "positionId"),
          ),
      )
      .first(),
    "Sessione non trovata",
  );
  await assertConductor(db, actor, {
    interviewerIds: session.interviewers.map((row) => row.userId),
  });

  if (session.status !== "in_progress") {
    throw new UserError("L'esercizio si apre solo durante la sessione");
  }

  const exercise = await findOrThrow(
    db.orm.public.Exercise.where({
      positionPhaseId: session.applicationPhase.positionPhaseId,
    })
      .select("id")
      .first(),
    "La fase non ha un esercizio",
  );

  const ref = toApplicationRef(session.applicationPhase.application);

  const existing = await db.orm.public.ExerciseAttempt.where({
    phaseSessionId: session.id,
  })
    .select("id", "token")
    .first();

  if (existing) {
    return {
      ...ref,
      sessionId: session.id,
      exerciseAttemptId: existing.id,
      token: existing.token,
      created: false,
    };
  }

  const created = await db.orm.public.ExerciseAttempt.select(
    "id",
    "token",
  ).create({
    phaseSessionId: session.id,
    candidateId: ref.candidateId,
    exerciseId: exercise.id,
    status: "pending",
    token: await generateExerciseAttemptToken(),
    answers: {},
  });

  return {
    ...ref,
    sessionId: session.id,
    exerciseAttemptId: created.id,
    token: created.token,
    created: true,
  };
}

/**
 * Loads the exercise attempt of a token and refuses it unless its session is live.
 * Candidate-facing actions call this before any write.
 */
export async function assertTokenLive(
  client: DbClient,
  token: string,
): Promise<{
  id: string;
  exerciseId: string;
  status: string;
  startedAt: Date | null;
  codebaseStartedAt: Date | null;
  answers: JsonValue;
  timeLimit: number | null;
}> {
  const exerciseAttempt = await findOrThrow(
    client.orm.public.ExerciseAttempt.where({ token })
      .select(
        "id",
        "exerciseId",
        "status",
        "startedAt",
        "codebaseStartedAt",
        "answers",
      )
      .include("phaseSession", (s) => s.select("status"))
      .include("exercise", (e) => e.select("timeLimit"))
      .first(),
    "Esercizio non trovato",
  );

  if (
    exerciseAttempt.status === "cancelled" ||
    exerciseAttempt.phaseSession.status !== "in_progress"
  ) {
    throw new UserError(EXERCISE_INACTIVE_MESSAGE);
  }

  return {
    id: exerciseAttempt.id,
    exerciseId: exerciseAttempt.exerciseId,
    status: exerciseAttempt.status,
    startedAt: exerciseAttempt.startedAt,
    codebaseStartedAt: exerciseAttempt.codebaseStartedAt,
    answers: exerciseAttempt.answers ?? null,
    timeLimit: exerciseAttempt.exercise.timeLimit,
  };
}

/** Cancels the pending or in-progress exercise attempt of a session, if it has one. */
export async function cancelSessionExercise(
  tx: DbTransaction,
  sessionId: string,
): Promise<void> {
  await tx.orm.public.ExerciseAttempt.where({ phaseSessionId: sessionId })
    .where((e) => e.status.in(["pending", "in_progress"]))
    .updateAndCount({ status: "cancelled" });
}
