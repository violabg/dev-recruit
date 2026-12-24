import { formatLongDateTime } from "@/lib/utils/dates";
import { peopleNames, personName } from "@/components/people/person-label";
import { LegalReminder } from "@/components/sessions/legal-reminder";
import { SessionFeedbackForm } from "@/components/sessions/session-feedback-form";
import { SessionReport } from "@/components/sessions/session-report";
import { StatusLine } from "@/components/status-line";
import { SessionPageHeader } from "@/components/sessions/session-page-header";
import { buttonVariants } from "@/components/ui/button";
import { requireViewer } from "@/lib/auth-server";
import { getSessionFeedbackPage } from "@/lib/data/sessions";
import { viewerOf } from "@/lib/services/visibility";
import { SESSION_STATUS_PRESENTATION } from "@/lib/presentation/session";
import { routes } from "@/lib/routes";
import { missingFeedback } from "@/lib/utils/next-turn";
import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { Suspense } from "react";
import { SessionFeedbackSkeleton } from "../fallbacks";

type Props = { params: Promise<{ sessionId: string }> };

/** Feedback of the session: own draft and, after submission, the panel's. */
export default function SessionFeedbackPage({ params }: Props) {
  return (
    <Suspense fallback={<SessionFeedbackSkeleton />}>
      <SessionFeedbackContent params={params} />
    </Suspense>
  );
}

async function SessionFeedbackContent({ params }: Props) {
  const { sessionId } = await params;
  const user = await requireViewer();
  await io(); // live read
  const session = await getSessionFeedbackPage(sessionId, viewerOf(user));

  if (!session) notFound();

  const my = session.myFeedback;
  const attempt = session.exerciseAttempt;
  const viewerId = user.id;
  const isInterviewerActor = user.actor === "interviewer";

  const missingColleagues =
    my?.status === "submitted"
      ? missingFeedback({
          status: session.status,
          interviewers: session.interviewers.map((person) => ({
            id: person.userId,
            name: person.name,
          })),
          submittedIds: [
            viewerId,
            ...session.otherFeedbacks.map((feedback) => feedback.interviewerId),
          ],
        })
      : [];

  return (
    <div className="flex flex-col gap-6">
      <SessionPageHeader step="Riscontri" session={session} />

      <LegalReminder />

      {!session.isInterviewer ? (
        <>
          <StatusLine
            actions={
              !isInterviewerActor ? (
                <Link
                  href={routes.application(session.applicationId)}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Vai alla candidatura
                </Link>
              ) : (
                <>
                  <Link
                    href={routes.home()}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    Le mie azioni
                  </Link>
                  <Link
                    href={routes.agenda()}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    Agenda
                  </Link>
                </>
              )
            }
          >
            {isInterviewerActor
              ? "Non partecipi a questa sessione."
              : "Non sei tra gli intervistatori: leggi i riscontri inviati."}
          </StatusLine>
          {!isInterviewerActor && (
            <SessionReport session={session} viewerId={viewerId} />
          )}
        </>
      ) : !my ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted-foreground">
            {session.status === "scheduled"
              ? "La sessione non è ancora iniziata."
              : `Sessione ${SESSION_STATUS_PRESENTATION[session.status].label.toLowerCase()}: nessun riscontro da scrivere.`}
          </p>
          {session.status === "scheduled" && (
            <Link
              href={routes.session(session.id)}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Vai a Prima della call
            </Link>
          )}
        </div>
      ) : my.status === "submitted" ? (
        <>
          <StatusLine
            tone={missingColleagues.length > 0 ? "waiting" : "done"}
            lead="Riscontro inviato"
            actions={
              !isInterviewerActor ? (
                <Link
                  href={routes.application(session.applicationId)}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Vai alla candidatura
                </Link>
              ) : (
                <Link
                  href={routes.home()}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Le mie azioni
                </Link>
              )
            }
          >
            {missingColleagues.length > 0
              ? `In attesa dei riscontri di ${peopleNames(missingColleagues, viewerId)}.`
              : `Tutti i riscontri sono inviati: ora tocca a ${personName(session.position.owner, viewerId)} decidere Avanti o Stop.`}
          </StatusLine>
          <SessionReport session={session} viewerId={viewerId} />
        </>
      ) : (
        <SessionFeedbackForm
          sessionId={session.id}
          sessionStatus={session.status}
          hasExercise={session.exercise !== null}
          attempt={
            attempt && {
              id: attempt.id,
              questions: attempt.questions,
              answers: attempt.answers,
              status: attempt.status,
              codebaseStartedAt: attempt.codebaseStartedAt,
            }
          }
          exerciseScores={my.exerciseScores}
          exerciseProposals={my.exerciseProposals}
          engagementType={session.position.engagementType}
          phaseName={session.phase.name}
          candidateFirstName={session.candidate.firstName}
          ownerName={personName(session.position.owner, viewerId)}
          hasColleagues={session.interviewers.length > 1}
          items={my.items}
          notes={my.notes}
          opinion={my.opinion}
          exerciseOutcome={my.exerciseOutcome}
          practicalInfo={my.practicalInfo}
        />
      )}

      <p className="text-muted-foreground text-xs">
        {formatLongDateTime(session.scheduledAt)}
      </p>
    </div>
  );
}
