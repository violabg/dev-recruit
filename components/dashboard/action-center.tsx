import { routes } from "@/lib/routes";
import {
  QueueList,
  QueueRow,
  QueueSummary,
  StationLine,
  StationStop,
  type QueueSummaryItem,
} from "@/components/flow";
import { buttonVariants } from "@/components/ui/button";
import { HelpTip } from "@/components/ui/help-tip";
import { CorrectionNotices } from "@/components/dashboard/correction-notices";
import type { ActionCenterData } from "@/lib/data/applications";
import type { CorrectionNotice } from "@/lib/data/history";
import type { ActorType } from "@/lib/prisma/client";
import { formatDate } from "@/lib/utils/dates";
import { formatSessionDateTime } from "@/lib/utils/session-calendar";
import {
  QUEUE_ANCHOR,
  QUEUE_HELP,
  QUEUE_TITLES,
  queuesForActor,
  type QueueKey,
} from "@/lib/presentation/action-queues";
import Link from "next/link";
import type { ReactNode } from "react";

function queueCounts(data: ActionCenterData): Record<QueueKey, number> {
  return {
    triage: data.triage.length,
    readyForDecision: data.readyForDecision.length,
    withoutSession: data.withoutSession.length,
    phasesToPrepare: data.phasesToPrepare.length,
    finalDecisions: data.finalDecisions.length,
    candidatesToNotify: data.candidatesToNotify?.length ?? 0,
    resumesToReview: data.resumesToReview?.length ?? 0,
    waitingForFeedback: data.waitingForFeedback?.length ?? 0,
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
  const items: QueueSummaryItem[] = queuesForActor(actor, data).map((key) => ({
    key,
    label: QUEUE_TITLES[key],
    count: counts[key],
    href: `#${QUEUE_ANCHOR[key]}`,
    tone: key === "waitingForFeedback" ? "warn" : "flow",
  }));
  return <QueueSummary items={items} />;
}


/**
 * Home "Le mie azioni": what waits for an action, one stop per queue. The
 * data arrives already filtered by the actor; every row leads to the page
 * where the action is done.
 */
export function ActionCenter({
  data,
  actor,
  notices = [],
}: {
  data: ActionCenterData;
  actor: ActorType;
  notices?: CorrectionNotice[];
}) {
  const counts = queueCounts(data);
  const keys = queuesForActor(actor, data);
  const tone = (key: QueueKey) =>
    counts[key] === 0
      ? "clear"
      : key === "waitingForFeedback"
        ? "warn"
        : "active";
  // The page's single primary: the first row of the first non-empty queue
  const firstKey = keys.find((key) => counts[key] > 0);
  const allClear = firstKey === undefined;

  const stop = (
    key: QueueKey,
    clearText: string,
    children: ReactNode,
    hint?: ReactNode,
  ) => (
    <StationStop
      id={QUEUE_ANCHOR[key]}
      title={QUEUE_TITLES[key]}
      count={counts[key]}
      tone={tone(key)}
      clearText={clearText}
      hint={hint}
      help={
        <HelpTip
          text={QUEUE_HELP[key]}
          label={`Informazioni su ${QUEUE_TITLES[key]}`}
        />
      }
    >
      <QueueList>{children}</QueueList>
    </StationStop>
  );

  const first = (key: QueueKey, index: number) =>
    firstKey === key && index === 0;

  return (
    <div className="flex flex-col gap-6">
      <CorrectionNotices notices={notices} />
      {allClear && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-sm">
          <p className="text-muted-foreground">
            {actor === "interviewer"
              ? "Tutto in pari. Controlla l'Agenda o apri una posizione per preparare le fasi."
              : "Nessuna azione in attesa sulle tue posizioni. Crea una nuova posizione o aprine una esistente per seguire le candidature."}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {actor === "interviewer" ? (
              <>
                <Link
                  href={routes.agenda()}
                  className={buttonVariants({ variant: "default", size: "sm" })}
                >
                  Vai all&apos;Agenda
                </Link>
                <Link
                  href={routes.positions()}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Vai alle posizioni
                </Link>
              </>
            ) : (
              <>
                <Link
                  href={routes.newPosition()}
                  className={buttonVariants({ variant: "default", size: "sm" })}
                >
                  Nuova posizione
                </Link>
                <Link
                  href={routes.positions()}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Vai alle posizioni
                </Link>
              </>
            )}
          </div>
        </div>
      )}

      <StationLine>
      {keys.includes("triage") &&
        stop(
          "triage",
          "Nessun CV da valutare",
          data.triage.map((item, index) => (
            <QueueRow
              key={item.applicationId}
              href={routes.application(item.applicationId)}
              title={item.candidateName}
              context={item.positionTitle}
              detail={`dal ${formatDate(item.createdAt)}`}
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
              href={routes.application(item.applicationId)}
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
              href={routes.newSession(item.applicationId, item.applicationPhaseId)}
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
              href={routes.positionPhase(item.positionId, item.positionPhaseId)}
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
              href={routes.applicationDecision(item.applicationId)}
              title={item.candidateName}
              context={item.positionTitle}
              verb="Decidi"
              primary={first("finalDecisions", index)}
            />
          )),
        )}

      {keys.includes("candidatesToNotify") &&
        stop(
          "candidatesToNotify",
          "Tutti i candidati sono avvisati",
          (data.candidatesToNotify ?? []).map((item, index) => (
            <QueueRow
              key={item.applicationId}
              href={routes.application(item.applicationId)}
              title={item.candidateName}
              context={item.positionTitle}
              detail={`chiusa il ${formatDate(item.closedAt)}`}
              verb="Avvisa"
              primary={first("candidatesToNotify", index)}
            />
          )),
        )}

      {keys.includes("resumesToReview") &&
        stop(
          "resumesToReview",
          "Nessun nuovo CV",
          (data.resumesToReview ?? []).map((item, index) => (
            <QueueRow
              key={item.applicationId}
              href={routes.application(item.applicationId)}
              title={item.candidateName}
              context={item.positionTitle}
              detail={`ricevuto il ${formatDate(item.receivedAt)}`}
              verb="Guarda il CV"
              primary={first("resumesToReview", index)}
            />
          )),
        )}

      {keys.includes("waitingForFeedback") &&
        stop(
          "waitingForFeedback",
          "Nessun riscontro in attesa",
          (data.waitingForFeedback ?? []).map((item, index) => {
            const missingNames = item.missingInterviewers
              .map((person) =>
                person.id === item.ownerId ? "tu" : person.name,
              )
              .join(", ");
            const progress =
              item.totalInterviewers > 1
                ? ` · ${item.submittedCount} di ${item.totalInterviewers} inviati`
                : "";
            return (
              <QueueRow
                key={item.sessionId}
                href={routes.application(item.applicationId)}
                title={item.candidateName}
                context={`${item.positionTitle} · ${item.phaseName}`}
                detail={`Manca: ${missingNames}${progress}`}
                verb="Apri"
                primary={first("waitingForFeedback", index)}
              />
            );
          }),
        )}

      {keys.includes("feedbackToWrite") &&
        stop(
          "feedbackToWrite",
          "Nessun riscontro da scrivere",
          data.feedbackToWrite.map((item, index) => (
            <QueueRow
              key={`${item.sessionId}-${item.interviewerId}`}
              applicationId={item.applicationId}
              href={routes.sessionFeedback(item.sessionId)}
              title={item.candidateName}
              context={item.positionTitle}
              detail={`${item.phaseName}, ${formatSessionDateTime(item.scheduledAt)}`}
              verb="Scrivi i riscontri"
              primary={first("feedbackToWrite", index)}
            />
          )),
        )}

      {keys.includes("upcomingSessions") &&
        stop(
          "upcomingSessions",
          "Nessuna sessione pianificata",
          data.upcomingSessions.map((item, index) => (
            <QueueRow
              key={item.sessionId}
              applicationId={item.applicationId}
              href={routes.session(item.sessionId)}
              title={item.candidateName}
              context={item.positionTitle}
              detail={`${item.status === "in_progress" ? "In corso · " : ""}${item.phaseName}, ${formatSessionDateTime(item.scheduledAt)}`}
              verb="Apri"
              primary={first("upcomingSessions", index)}
            />
          )),
        )}
      </StationLine>
    </div>
  );
}
