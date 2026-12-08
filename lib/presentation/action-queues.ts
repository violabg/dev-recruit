import type { ActorType } from "@/lib/prisma/client";

/**
 * The home queues per actor. The owner sees the work of the positions they
 * are responsible for; the interviewer sees their panels. Titles are shared by
 * the summary, the stops and the skeleton.
 */
export const QUEUE_TITLES = {
  triage: "CV da valutare",
  readyForDecision: "Pronte per avanti/stop",
  withoutSession: "Senza sessione",
  phasesToPrepare: "Fasi da preparare",
  finalDecisions: "Decisioni finali",
  upcomingSessions: "Sessioni in arrivo",
  feedbackToWrite: "Riscontri da scrivere",
} as const;

export type QueueKey = keyof typeof QUEUE_TITLES;

const OWNER_QUEUES: readonly QueueKey[] = [
  "triage",
  "readyForDecision",
  "withoutSession",
  "phasesToPrepare",
  "finalDecisions",
];

const INTERVIEWER_QUEUES: readonly QueueKey[] = [
  "phasesToPrepare",
  "upcomingSessions",
  "feedbackToWrite",
];

/** The queues of an actor, in board order (shared with the MCP widget) */
export function queuesForActor(
  actor: ActorType,
  data?: {
    upcomingSessions: readonly unknown[];
    feedbackToWrite: readonly unknown[];
  },
): readonly QueueKey[] {
  if (actor === "interviewer") return INTERVIEWER_QUEUES;

  const queues: QueueKey[] = [...OWNER_QUEUES];
  if (data && data.upcomingSessions.length > 0) {
    queues.push("upcomingSessions");
  }
  if (data && data.feedbackToWrite.length > 0) {
    queues.push("feedbackToWrite");
  }
  return queues;
}
