"use client";

import { routes } from "@/lib/routes";
import { formatLongDateTime, formatShortDate } from "@/lib/utils/dates";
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
import { advanceApplicationPhaseAction } from "@/lib/actions/application-phases";
import type { StoryPhase } from "@/lib/data/applications";
import Link from "next/link";
import { useRouter } from "next/navigation";

/**
 * Body of a phase stop: the preparation link, sessions (each opens its page,
 * where it is edited), exercise outcomes, submitted feedbacks, and on the current
 * phase the next step next to Stop.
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
}) {
  const router = useRouter();
  const { run, isPending } = useAction();

  const advance = () => {
    run(
      () =>
        advanceApplicationPhaseAction({
          applicationPhaseId: phase.applicationPhaseId,
        }),
      {
        success: "Fase avanzata",
        onSuccess: () => router.refresh(),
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

  return (
    <div className="flex flex-col gap-4">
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
                session.interviewers.length > 0 &&
                (() => {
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
                      Riscontri: {sent} di {session.interviewers.length}{" "}
                      inviati
                      {missing.length > 0 &&
                        ` · mancano: ${peopleNames(missing, viewerId)}`}
                    </p>
                  );
                })()}
              {session.exerciseOutcomeSummary.length > 0 && (
                <p className="text-sm">
                  Esito dell&apos;esercizio:{" "}
                  {session.exerciseOutcomeSummary
                    .map((outcome) => EXERCISE_OUTCOME_LABEL[outcome])
                    .join(", ")}
                </p>
              )}
              <SubmittedFeedbacks feedbacks={session.feedbacks} />
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {phase.outcome === "stop" || phase.status === "stopped" ? (
          <p className="text-sm">
            Stop{phase.reason ? ` · ${phase.reason}` : ""}
            {phase.note ? ` · ${phase.note}` : ""}
            {decidedBy}
          </p>
        ) : phase.status === "advanced" ? (
          <p className="text-sm">Avanti{decidedBy}</p>
        ) : current && phase.status === "awaiting_decision" && ownerName ? (
          <p className="text-muted-foreground text-sm">
            Avanti o stop li decide {ownerName}, responsabile della posizione.
          </p>
        ) : current && phase.status === "awaiting_decision" ? (
          <Button type="button" data-agent-confirm={`Confermi il superamento della fase ${phase.name} per ${applicationLabel}?`} onClick={advance} disabled={isPending}>
            Avanti
          </Button>
        ) : current && phase.status === "pending" ? (
          <Link
            href={
              routes.newSession(applicationId, phase.applicationPhaseId)
            }
            className={buttonVariants()}
          >
            Pianifica sessione
          </Link>
        ) : current && phase.status === "session_planned" ? (
          (() => {
            const active = phase.sessions.find(
              (session) =>
                session.status === "scheduled" ||
                session.status === "in_progress",
            );
            return active ? (
              <Link
                href={routes.session(active.id)}
                className={buttonVariants()}
              >
                Apri la sessione
              </Link>
            ) : null;
          })()
        ) : null}
        {current && open && !ownerName && (
          <StopApplicationButton
            applicationId={applicationId}
            reasons={reasons}
          />
        )}
      </div>
    </div>
  );
}
