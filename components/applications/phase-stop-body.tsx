"use client";

import { routes } from "@/lib/routes";
import { formatLongDateTime, formatShortDate } from "@/lib/utils/dates";
import { StatusLine } from "@/components/status-line";
import { useAction } from "@/hooks/use-action";
import { StopApplicationButton } from "@/components/applications/reason-dialog";
import { peopleNames } from "@/components/people/person-label";
import { storyTurnSession } from "@/lib/utils/application-turn";
import { missingFeedback } from "@/lib/utils/next-turn";
import { SubmittedFeedbacks } from "@/components/sessions/submitted-feedbacks";
import {
  SESSION_STATUS_PRESENTATION,
  EXERCISE_OUTCOME_LABEL,
} from "@/lib/presentation/session";
import { PHASE_PREPARATION_LINK } from "@/lib/presentation/phase";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { confirmDialog } from "@/components/ui/confirm-dialog";
import { advanceApplicationPhaseAction } from "@/lib/actions/application-phases";
import type { StoryPhase } from "@/lib/data/applications";
import type { EngagementType } from "@/lib/db-types";
import Link from "next/link";

/**
 * Body of a phase stop: the preparation link, sessions (each opens its page,
 * where it is edited) and submitted feedbacks. The status line on top says who
 * acts and, on the current phase, holds the next step next to Stop.
 */
export function PhaseStopBody({
  applicationId,
  positionId,
  applicationLabel,
  phase,
  current,
  reasons,
  viewerId,
  ownerName,
  organizes,
  nextPhaseName,
  engagementType,
}: {
  applicationId: string;
  positionId: string;
  applicationLabel: string;
  phase: StoryPhase;
  current: boolean;
  reasons: { id: string; label: string }[];
  /** The viewer, shown as "tu" among the interviewers */
  viewerId: string;
  /** The responsible, or null when the viewer is the responsible */
  ownerName: string | null;
  /** Whether the viewer plans the sessions: the responsible or an admin */
  organizes: boolean;
  /** Where Avanti leads; null after the last phase, when the decision comes */
  nextPhaseName: string | null;
  engagementType: EngagementType;
}) {
  const { run, isPending } = useAction();

  const advance = async () => {
    const confirmed = await confirmDialog({
      title: `Superata la fase ${phase.name}?`,
      description: `${applicationLabel} passa ${
        nextPhaseName ? `alla fase ${nextPhaseName}` : "alla decisione finale"
      }. Solo un amministratore può tornare indietro.`,
      confirmLabel: "Conferma Avanti",
      destructive: false,
      agentConfirm: `Confermi il superamento della fase ${phase.name} per ${applicationLabel}?`,
    });
    if (!confirmed) return;
    run(
      () =>
        advanceApplicationPhaseAction({
          applicationPhaseId: phase.applicationPhaseId,
        }),
      {
        success: "Fase avanzata",
      },
    );
  };

  const decidedBy = [
    phase.decidedByName,
    phase.decidedAt
      ? formatShortDate(phase.decidedAt)
      : null,
  ]
    .filter(Boolean)
    .map((part) => ` · ${part}`)
    .join("");

  const preparationHref = routes.positionPhase(positionId, phase.positionPhaseId);
  const open = phase.status !== "stopped" && phase.status !== "advanced";

  const activeSession = phase.sessions.find(
    (session) =>
      session.status === "scheduled" || session.status === "in_progress",
  );
  const missing = phase.sessions.flatMap((session) =>
    session.status === "completed"
      ? missingFeedback(storyTurnSession(session))
      : [],
  );
  const noShow = phase.sessions.findLast(
    (session) => session.status === "no_show",
  );
  const stopButton = current && open && !ownerName && (
    <StopApplicationButton applicationId={applicationId} reasons={reasons} />
  );

  /** Where the phase stands and who acts, with the page's primary button */
  const renderStatus = () => {
    if (phase.outcome === "stop" || phase.status === "stopped") {
      return (
        <StatusLine>
          Stop{phase.reason ? ` · ${phase.reason}` : ""}
          {phase.note ? ` · ${phase.note}` : ""}
          {decidedBy}
        </StatusLine>
      );
    }
    if (phase.status === "advanced") {
      return <StatusLine>Avanti{decidedBy}</StatusLine>;
    }
    if (!current) return null;
    if (phase.status === "awaiting_decision") {
      return ownerName ? (
        <StatusLine>
          Avanti o stop li decide {ownerName}, responsabile della posizione.
        </StatusLine>
      ) : (
        <StatusLine
          tone="turn"
          lead="Tocca a te"
          actions={
            <>
              {stopButton}
              <Button
                type="button"
                onClick={advance}
                disabled={isPending}
              >
                Avanti
              </Button>
            </>
          }
        >
          i riscontri sono tutti inviati, decidi se andare avanti
        </StatusLine>
      );
    }
    if (phase.status === "pending") {
      return (
        <StatusLine
          tone={ownerName ? "neutral" : "turn"}
          lead={ownerName ? undefined : "Tocca a te"}
          actions={
            organizes && (
              <>
                {stopButton}
                <Link
                  href={routes.newSession(applicationId, phase.applicationPhaseId)}
                  className={buttonVariants()}
                >
                  Pianifica sessione
                </Link>
              </>
            )
          }
        >
          {noShow &&
            `${ownerName ? "Il" : "il"} candidato non si è presentato il ${formatShortDate(noShow.scheduledAt)}: `}
          {ownerName
            ? `${noShow ? "la" : "La"} ${noShow ? "nuova " : ""}sessione la pianifica ${ownerName}, responsabile della posizione.`
            : noShow
              ? "pianifica un'altra sessione o ferma la candidatura"
              : "pianifica la sessione di questa fase"}
        </StatusLine>
      );
    }
    return (
      <StatusLine
        tone={!activeSession && missing.length > 0 ? "waiting" : "neutral"}
        lead={
          activeSession
            ? SESSION_STATUS_PRESENTATION[activeSession.status].label
            : missing.length > 0
              ? "In attesa dei riscontri"
              : undefined
        }
        actions={
          (stopButton || activeSession) && (
            <>
              {stopButton}
              {activeSession && (
                <Link
                  href={routes.session(activeSession.id)}
                  className={buttonVariants()}
                >
                  Apri la sessione
                </Link>
              )}
            </>
          )
        }
      >
        {activeSession
          ? formatLongDateTime(activeSession.scheduledAt)
          : missing.length > 0
            ? `mancano: ${peopleNames(missing, viewerId)}`
            : "Nessuna sessione attiva"}
      </StatusLine>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {renderStatus()}

      {phase.isPrepared ? (
        <p className="text-muted-foreground text-sm">
          Preparazione della fase pronta.{" "}
          <Link
            href={preparationHref}
            className="font-medium text-primary-ink hover:underline"
          >
            Vedi o modifica la preparazione
          </Link>
        </p>
      ) : (
        <p className="bg-warning/10 px-3 py-2 rounded-md text-warning text-sm">
          Fase da preparare: mancano la checklist o gli intervistatori. Puoi già
          pianificare, ma conviene prepararla prima della call.{" "}
          <Link
            href={preparationHref}
            className="font-medium underline"
          >
            {PHASE_PREPARATION_LINK.prepare}
          </Link>
        </p>
      )}

      {phase.sessions.length === 0 ? (
        <p className="text-muted-foreground text-sm">Nessuna sessione.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {phase.sessions.map((session) => (
            <li
              key={session.id}
              className="flex flex-col gap-2 bg-card p-3 border rounded-lg"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  className={SESSION_STATUS_PRESENTATION[session.status].badge}
                >
                  {SESSION_STATUS_PRESENTATION[session.status].label}
                </Badge>
                <span className="text-sm">
                  {formatLongDateTime(session.scheduledAt)}
                </span>
                {session.meetingUrl && (
                  <a
                    href={session.meetingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary text-sm hover:underline"
                  >
                    Link riunione
                  </a>
                )}
                <Link
                  href={routes.session(session.id)}
                  className={`ml-auto ${buttonVariants({ variant: "outline", size: "sm" })}`}
                >
                  {session.status === "scheduled"
                    ? "Apri o modifica"
                    : "Apri la sessione"}
                </Link>
              </div>
              {session.interviewers.length > 0 && (
                <p className="text-muted-foreground text-sm">
                  Intervistatori:{" "}
                  {peopleNames(
                    session.interviewers.map((i) => ({ id: i.userId, name: i.name })),
                    viewerId,
                  )}
                </p>
              )}
              {session.status === "completed" &&
                session.interviewers.length > 0 && (
                  <FeedbackCount session={session} viewerId={viewerId} />
                )}
              {session.feedbacks.length === 0 &&
                session.exerciseOutcomeSummary.length > 0 && (
                <p className="text-sm">
                  Esito dell&apos;esercizio:{" "}
                  {session.exerciseOutcomeSummary
                    .map((outcome) => EXERCISE_OUTCOME_LABEL[outcome])
                    .join(", ")}
                </p>
              )}
              {(session.feedbacks.length > 0 || session.status === "completed") && (
                <SubmittedFeedbacks
                  feedbacks={session.feedbacks}
                  panelSize={session.interviewers.length}
                  viewerId={viewerId}
                  engagementType={engagementType}
                  answers={session.exerciseAttempt?.answers}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** How many of the panel sent their feedback, and who is missing. */
function FeedbackCount({
  session,
  viewerId,
}: {
  session: StoryPhase["sessions"][number];
  viewerId: string;
}) {
  const missing = missingFeedback(storyTurnSession(session));
  const sent = session.interviewers.length - missing.length;
  return (
    <p
      className={
        missing.length > 0
          ? "text-warning text-sm"
          : "text-muted-foreground text-sm"
      }
    >
      Riscontri: {sent} di {session.interviewers.length} inviati
      {missing.length > 0 && ` · mancano: ${peopleNames(missing, viewerId)}`}
    </p>
  );
}
