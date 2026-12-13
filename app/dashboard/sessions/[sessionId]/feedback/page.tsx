import { formatLongDateTime } from "@/lib/utils/dates";
import { peopleNames, personName } from "@/components/people/person-label";
import { LegalReminder } from "@/components/sessions/legal-reminder";
import { SessionFeedbackForm } from "@/components/sessions/session-feedback-form";
import { SubmittedFeedbacks } from "@/components/sessions/submitted-feedbacks";
import { SessionPageHeader } from "@/components/sessions/session-page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth-server";
import { getSessionFeedbackPage } from "@/lib/data/sessions";
import { viewerOf } from "@/lib/services/visibility";
import { SESSION_STATUS_PRESENTATION } from "@/lib/presentation/session";
import { routes } from "@/lib/routes";
import { missingFeedback } from "@/lib/utils/next-turn";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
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
  await connection();

  const { sessionId } = await params;
  const user = await getCurrentUser();
  const session = await getSessionFeedbackPage(sessionId, viewerOf(user));

  if (!session) notFound();

  const my = session.myFeedback;
  const attempt = session.exerciseAttempt;
  const viewerId = user?.id ?? "";
  const isInterviewerActor = user?.actor === "interviewer";
  const myName =
    session.interviewers.find((person) => person.userId === viewerId)?.name ??
    "Tu";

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
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted-foreground">
            Non partecipi a questa sessione.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {!isInterviewerActor ? (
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
            )}
          </div>
        </div>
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
          <Card>
            <CardHeader>
              <CardTitle>Il tuo riscontro</CardTitle>
            </CardHeader>
            <CardContent>
              <SubmittedFeedbacks
                engagementType={session.position.engagementType}
                feedbacks={[
                  {
                    id: my.id,
                    interviewerName: myName,
                    submittedAt: my.submittedAt ?? session.scheduledAt,
                    notes: my.notes,
                    exerciseOutcome: my.exerciseOutcome,
                    practicalInfo: my.practicalInfo,
                    exerciseScore: my.exerciseScore,
                    items: my.items.map((item) => ({
                      text: item.text,
                      kind: item.kind,
                      checked: item.checked,
                      note: item.note,
                    })),
                  },
                ]}
              />
            </CardContent>
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3 text-sm">
            <span className="text-muted-foreground">
              {missingColleagues.length > 0
                ? `In attesa dei riscontri di ${peopleNames(missingColleagues, viewerId)}.`
                : `Tutti i riscontri sono inviati: ora tocca a ${personName(session.position.owner, viewerId)} decidere Avanti o Stop.`}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {!isInterviewerActor ? (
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
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    Le mie azioni
                  </Link>
                  <Link
                    href={routes.agenda()}
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    Agenda
                  </Link>
                </>
              )}
            </div>
          </div>

          {session.otherFeedbacks.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Riscontri degli altri intervistatori</CardTitle>
              </CardHeader>
              <CardContent>
                <SubmittedFeedbacks
                  engagementType={session.position.engagementType}
                  feedbacks={session.otherFeedbacks.map((feedback, index) => ({
                    id: `other-${index}`,
                    interviewerName: feedback.interviewerName,
                    submittedAt: feedback.submittedAt,
                    notes: feedback.notes,
                    exerciseOutcome: feedback.exerciseOutcome,
                    practicalInfo: feedback.practicalInfo,
                    exerciseScore: feedback.exerciseScore,
                    items: feedback.items.map((item) => ({
                      ...item,
                      kind: "checklist",
                    })),
                  }))}
                />
              </CardContent>
            </Card>
          )}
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
              evaluation: attempt.evaluation,
              codebaseStartedAt: attempt.codebaseStartedAt,
            }
          }
          exerciseScores={my.exerciseScores}
          engagementType={session.position.engagementType}
          phaseName={session.phase.name}
          candidateFirstName={session.candidate.firstName}
          items={my.items}
          notes={my.notes}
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
