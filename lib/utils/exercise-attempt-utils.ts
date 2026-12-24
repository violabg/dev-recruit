import { addMinutes, isAfter, parseISO } from "date-fns";

/**
 * Exercise attempt lifecycle rules. Pure functions shared by the server actions and
 * the client timers, so "has this exercise attempt run out of time?" has exactly one
 * answer.
 */

/** Refusal of every candidate action once the session is over or the attempt cancelled */
export const EXERCISE_INACTIVE_MESSAGE = "L'esercizio non è più attivo";

type DateInput = string | Date | null | undefined;

type TimedExerciseAttempt = {
  status: string;
  startedAt: DateInput;
  timeLimit: number | null | undefined;
};

const toDate = (value: string | Date) =>
  typeof value === "string" ? parseISO(value) : new Date(value);

/**
 * Seconds after the time limit during which a last answer is still accepted.
 * The candidate's timer and the server clock never agree to the second, and
 * the answer being typed when time runs out is submitted right after.
 */
export const EXPIRY_GRACE_SECONDS = 60;

export function getExerciseAttemptExpiryDate(
  startedAt: DateInput,
  timeLimitMinutes: number | null | undefined,
) {
  if (!startedAt || !timeLimitMinutes || timeLimitMinutes <= 0) return null;
  return addMinutes(toDate(startedAt), timeLimitMinutes);
}

export function isExerciseAttemptExpired(
  startedAt: DateInput,
  completedAt: DateInput,
  timeLimitMinutes: number | null | undefined,
  now: Date = new Date(),
) {
  if (!startedAt) return false; // not started yet
  if (completedAt) return false; // already completed
  if (!timeLimitMinutes || timeLimitMinutes <= 0) return false; // no time limit configured

  const expiry = getExerciseAttemptExpiryDate(startedAt, timeLimitMinutes);
  if (!expiry) return false;
  return isAfter(now, expiry);
}

/**
 * Seconds left before the time limit: null when there is no limit or the
 * exercise attempt has not started, 0 once the time is up.
 */
export function getRemainingSeconds(
  startedAt: DateInput,
  timeLimitMinutes: number | null | undefined,
  now: Date = new Date(),
): number | null {
  const expiry = getExerciseAttemptExpiryDate(startedAt, timeLimitMinutes);
  if (!expiry || !timeLimitMinutes) return null;

  const remaining = Math.ceil((expiry.getTime() - now.getTime()) / 1000);
  return Math.max(0, Math.min(remaining, timeLimitMinutes * 60));
}

export type ExerciseAttemptState =
  | "pending"
  | "in_progress"
  /** Started, not closed, and past the time limit */
  | "expired"
  | "completed"
  | "cancelled";

/**
 * The effective state of an exercise attempt. The stored status only changes when
 * something writes it, so an in-progress exercise attempt past its time limit is
 * reported as "expired" here.
 */
export function exerciseAttemptState(
  exerciseAttempt: TimedExerciseAttempt,
  now: Date = new Date(),
): ExerciseAttemptState {
  if (exerciseAttempt.status === "completed") return "completed";
  if (exerciseAttempt.status === "cancelled") return "cancelled";
  if (!exerciseAttempt.startedAt || exerciseAttempt.status === "pending")
    return "pending";

  return isExerciseAttemptExpired(
    exerciseAttempt.startedAt,
    null,
    exerciseAttempt.timeLimit,
    now,
  )
    ? "expired"
    : "in_progress";
}

/** Whether an answer submitted at `now` is still accepted. */
export function acceptsAnswers(
  exerciseAttempt: TimedExerciseAttempt,
  now: Date = new Date(),
): boolean {
  const graceStart = new Date(now.getTime() - EXPIRY_GRACE_SECONDS * 1000);
  const state = exerciseAttemptState(exerciseAttempt, graceStart);
  return state === "pending" || state === "in_progress";
}
