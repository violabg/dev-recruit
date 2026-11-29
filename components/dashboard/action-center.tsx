import {
  QueueList,
  QueueRow,
  QueueSummary,
  StationLine,
  StationStop,
  type QueueSummaryItem,
} from "@/components/flow";
import type { ActionCenterData } from "@/lib/data/applications";
import type { ActorType } from "@/lib/prisma/client";
import { formatDate } from "@/lib/utils";
import { formatSessionDateTime } from "@/lib/utils/session-calendar";
import type { ReactNode } from "react";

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

const SUMMARY_LABELS: Record<QueueKey, string> = {
  triage: "CV da valutare",
  readyForDecision: "Pronte per avanti/stop",
  withoutSession: "Senza sessione",
  phasesToPrepare: "Fasi da preparare",
  finalDecisions: "Decisioni finali",
  upcomingSessions: "Sessioni in arrivo",
  feedbackToWrite: "Riscontri da scrivere",
};

const QUEUE_ANCHOR: Record<QueueKey, string> = {
  triage: "coda-triage",
  readyForDecision: "coda-avanti-stop",
  withoutSession: "coda-senza-sessione",
  phasesToPrepare: "coda-fasi",
  finalDecisions: "coda-decisioni",
  upcomingSessions: "coda-sessioni",
  feedbackToWrite: "coda-riscontri",
};

export const QUEUE_KEYS = Object.keys(QUEUE_TITLES) as QueueKey[];

/** The queues of an actor, in board order (shared with the MCP widget) */
export function queuesForActor(actor: ActorType): readonly QueueKey[] {
  return actor === "interviewer" ? INTERVIEWER_QUEUES : OWNER_QUEUES;
}

function queueCounts(data: ActionCenterData): Record<QueueKey, number> {
  return {
    triage: data.triage.length,
    readyForDecision: data.readyForDecision.length,
    withoutSession: data.withoutSession.length,
    phasesToPrepare: data.phasesToPrepare.length,
    finalDecisions: data.finalDecisions.length,
    upcomingSessions: data.upcomingSessions.length,
    feedbackToWrite: data.feedbackToWrite.length,
  };
}

/** Counts of the queues of the actor, for the header band. */
export function ActionSummary({
  data,
  actor,
}: {
  data: ActionCenterData;
  actor: ActorType;
}) {
  const counts = queueCounts(data);
  const items: QueueSummaryItem[] = queuesForActor(actor).map((key) => ({
    key,
    label: SUMMARY_LABELS[key],
    count: counts[key],
    href: `#${QUEUE_ANCHOR[key]}`,
    tone: "flow",
  }));
  return <QueueSummary items={items} />;
}

export { SUMMARY_LABELS as QUEUE_SUMMARY_LABELS };

/**
 * Home "Le mie azioni": what waits for an action, one stop per queue. The
 * data arrives already filtered by the actor; every row leads to the page
 * where the action is done.
 */
export function ActionCenter({
  data,
  actor,
}: {
  data: ActionCenterData;
  actor: ActorType;
}) {
  const counts = queueCounts(data);
  const keys = queuesForActor(actor);
  const tone = (key: QueueKey) => (counts[key] === 0 ? "clear" : "active");
  // The page's single primary: the first row of the first non-empty queue
  const firstKey = keys.find((key) => counts[key] > 0);

  const stop = (key: QueueKey, clearText: string, children: ReactNode) => (
    <StationStop
      id={QUEUE_ANCHOR[key]}
      title={QUEUE_TITLES[key]}
      count={counts[key]}
      tone={tone(key)}
      clearText={clearText}
    >
      <QueueList>{children}</QueueList>
    </StationStop>
  );

  const first = (key: QueueKey, index: number) =>
    firstKey === key && index === 0;

  return (
    <StationLine>
      {keys.includes("triage") &&
        stop(
          "triage",
          "Nessun CV da valutare",
          data.triage.map((item, index) => (
            <QueueRow
              key={item.applicationId}
              href={`/dashboard/applications/${item.applicationId}`}
              title={item.candidateName}
              context={item.positionTitle}
              detail={`dal ${formatDate(new Date(item.createdAt).toISOString())}`}
              verb="Triage"
              primary={first("triage", index)}
            />
          )),
        )}

      {keys.includes("readyForDecision") &&
        stop(
          "readyForDecision",
          "Nessuna fase pronta",
          data.readyForDecision.map((item, index) => (
            <QueueRow
              key={item.applicationPhaseId}
              href={`/dashboard/applications/${item.applicationId}`}
              title={item.candidateName}
              context={item.positionTitle}
              detail={item.phaseName}
              verb="Avanti o stop"
              primary={first("readyForDecision", index)}
            />
          )),
        )}

      {keys.includes("withoutSession") &&
        stop(
          "withoutSession",
          "Tutte le fasi hanno una sessione",
          data.withoutSession.map((item, index) => (
            <QueueRow
              key={item.applicationPhaseId}
              href={`/dashboard/applications/${item.applicationId}/sessions/new?phase=${item.applicationPhaseId}`}
              title={item.candidateName}
              context={item.positionTitle}
              detail={item.phaseName}
              verb="Pianifica"
              primary={first("withoutSession", index)}
            />
          )),
        )}

      {keys.includes("phasesToPrepare") &&
        stop(
          "phasesToPrepare",
          "Tutte le fasi sono preparate",
          data.phasesToPrepare.map((item, index) => (
            <QueueRow
              key={item.positionPhaseId}
              href={`/dashboard/positions/${item.positionId}/phases/${item.positionPhaseId}`}
              title={item.positionTitle}
              detail={item.phaseName}
              verb="Prepara"
              primary={first("phasesToPrepare", index)}
            />
          )),
        )}

      {keys.includes("finalDecisions") &&
        stop(
          "finalDecisions",
          "Nessuna decisione da prendere",
          data.finalDecisions.map((item, index) => (
            <QueueRow
              key={item.applicationId}
              href={`/dashboard/applications/${item.applicationId}/decision`}
              title={item.candidateName}
              context={item.positionTitle}
              verb="Decidi"
              primary={first("finalDecisions", index)}
            />
          )),
        )}

      {keys.includes("upcomingSessions") &&
        stop(
          "upcomingSessions",
          "Nessuna sessione in arrivo",
          data.upcomingSessions.map((item, index) => (
            <QueueRow
              key={item.sessionId}
              href={`/dashboard/sessions/${item.sessionId}`}
              title={item.candidateName}
              context={item.positionTitle}
              detail={`${item.phaseName}, ${formatSessionDateTime(item.scheduledAt)}`}
              verb="Apri"
              primary={first("upcomingSessions", index)}
            />
          )),
        )}

      {keys.includes("feedbackToWrite") &&
        stop(
          "feedbackToWrite",
          "Nessun riscontro da scrivere",
          data.feedbackToWrite.map((item, index) => (
            <QueueRow
              key={`${item.sessionId}-${item.interviewerId}`}
              href={`/dashboard/sessions/${item.sessionId}/feedback`}
              title={item.candidateName}
              context={item.positionTitle}
              detail={`${item.phaseName}, ${formatSessionDateTime(item.scheduledAt)}`}
              verb="Scrivi i riscontri"
              primary={first("feedbackToWrite", index)}
            />
          )),
        )}
    </StationLine>
  );
}
