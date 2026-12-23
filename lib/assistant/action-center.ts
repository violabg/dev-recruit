import type { ActionCenterForUser } from "@/lib/data/applications";
import {
  QUEUE_TITLES,
  queuesForActor,
  type QueueKey,
} from "@/lib/presentation/action-queues";
import { ACTOR_TYPE_LABEL } from "@/lib/presentation/user";
import { routes } from "@/lib/routes";
import { formatSessionDateTime } from "@/lib/utils/session-calendar";

const join = (...parts: string[]) => parts.join(" · ");

export function actionCenterSummary({ actor, data }: ActionCenterForUser) {
  const queues = queuesForActor(actor, data).flatMap((key) => {
    const count = data[key]?.length ?? 0;
    return count
      ? [{ title: QUEUE_TITLES[key], count, items: queueRows(key, data) }]
      : [];
  });
  const label = ACTOR_TYPE_LABEL[actor];
  const summary = queues.length
    ? queues.map(({ title, count }) => `${title}: ${count}`).join("\n")
    : `Nessuna azione in attesa (${label}).`;
  return { actor, summary, queues };
}

const MAX_ROWS_PER_QUEUE = 6;

function queueRows(key: QueueKey, data: ActionCenterForUser["data"]) {
  switch (key) {
    case "triage":
      return data.triage.slice(0, MAX_ROWS_PER_QUEUE).map((row) => ({
        title: row.candidateName,
        meta: join(row.positionTitle, "Triage"),
        path: routes.application(row.applicationId),
      }));
    case "readyForDecision":
      return data.readyForDecision.slice(0, MAX_ROWS_PER_QUEUE).map((row) => ({
        title: row.candidateName,
        meta: join(row.positionTitle, row.phaseName),
        path: routes.application(row.applicationId),
      }));
    case "withoutSession":
      return data.withoutSession.slice(0, MAX_ROWS_PER_QUEUE).map((row) => ({
        title: row.candidateName,
        meta: join(row.positionTitle, row.phaseName),
        path: routes.newSession(row.applicationId, row.applicationPhaseId),
      }));
    case "phasesToPrepare":
      return data.phasesToPrepare.slice(0, MAX_ROWS_PER_QUEUE).map((row) => ({
        title: row.phaseName,
        meta: row.positionTitle,
        path: routes.positionPhase(row.positionId, row.positionPhaseId),
      }));
    case "finalDecisions":
      return data.finalDecisions.slice(0, MAX_ROWS_PER_QUEUE).map((row) => ({
        title: row.candidateName,
        meta: row.positionTitle,
        path: routes.applicationDecision(row.applicationId),
      }));
    case "candidatesToNotify":
    case "resumesToReview":
      return (data[key] ?? []).slice(0, MAX_ROWS_PER_QUEUE).map((row) => ({
        title: row.candidateName,
        meta: row.positionTitle,
        path: routes.application(row.applicationId),
      }));
    case "waitingForFeedback":
      return (data.waitingForFeedback ?? [])
        .slice(0, MAX_ROWS_PER_QUEUE)
        .map((row) => {
          const missingNames = row.missingInterviewers
            .map((person) => (person.id === row.ownerId ? "tu" : person.name))
            .join(", ");
          return {
            title: row.candidateName,
            meta: join(
              row.positionTitle,
              row.phaseName,
              `Manca: ${missingNames}`,
            ),
            path: routes.application(row.applicationId),
          };
        });
    case "upcomingSessions":
      return data.upcomingSessions.slice(0, MAX_ROWS_PER_QUEUE).map((row) => {
        return {
          title: row.candidateName,
          meta: join(
            row.positionTitle,
            row.phaseName,
            formatSessionDateTime(row.scheduledAt),
          ),
          path: routes.session(row.sessionId),
        };
      });
    case "feedbackToWrite":
      return data.feedbackToWrite.slice(0, MAX_ROWS_PER_QUEUE).map((row) => ({
        title: row.candidateName,
        meta: join(
          row.positionTitle,
          row.phaseName,
          formatSessionDateTime(row.scheduledAt),
        ),
        path: routes.sessionFeedback(row.sessionId),
      }));
  }
}
