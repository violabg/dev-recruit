import { io } from "next/cache";
import { routes } from "@/lib/routes";
import { fullName } from "@/lib/presentation/person";
import { PHASE_PREPARATION_LINK } from "@/lib/presentation/phase";
import {
  SESSION_ITEM_GROUPS,
  phaseQuestionsLabel,
  sessionQuestionsLabel,
} from "@/lib/presentation/session";
import { peopleNames, personName } from "@/components/people/person-label";
import { LegalReminder } from "@/components/sessions/legal-reminder";
import {
  SessionSecondaryActions,
  SessionStatusLine,
} from "@/components/sessions/session-actions";
import { SessionQuestionsEditor } from "@/components/sessions/session-questions-editor";
import { EditSessionButton } from "@/components/sessions/edit-session-button";
import { SessionPageHeader } from "@/components/sessions/session-page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireViewer } from "@/lib/auth-server";
import {
  getSessionPreparationFor,
  hasSubmittedFeedback,
} from "@/lib/data/sessions";
import { getUserOptions } from "@/lib/data/users";
import { resumePublicUrl } from "@/lib/services/r2-storage";
import { resumeSupport } from "@/lib/utils/file-validation";
import { formatArchiveSize, isSafeHttpUrl } from "@/lib/utils/codebase-url";
import { formatSessionDateTime } from "@/lib/utils/session-calendar";
import { isSessionOverdue } from "@/lib/utils/session-status";
import { WorkSection } from "@/components/work-section";
import { Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { viewerOf } from "@/lib/services/visibility";
import { Suspense } from "react";
import { SessionPageSkeleton } from "./fallbacks";

type Props = { params: Promise<{ sessionId: string }> };

/** Session before the call: material of this phase only. */
export default function SessionPage({ params }: Props) {
  return (
    <Suspense fallback={<SessionPageSkeleton />}>
      <SessionContent params={params} />
    </Suspense>
  );
}

async function SessionContent({ params }: Props) {
  const { sessionId } = await params;
  const [user, users] = await Promise.all([requireViewer(), getUserOptions()]);
  const session = await getSessionPreparationFor(sessionId, viewerOf(user));

  if (!session) notFound();

  const viewerId = user.id;
  const isInterviewer = session.interviewers.some(
    (interviewer) => interviewer.userId === viewerId,
  );
  await io(); // whether the feedback was sent is a live read
  const myFeedbackSubmitted =
    session.status === "completed" && isInterviewer
      ? await hasSubmittedFeedback(session.id, viewerId)
      : false;
  const candidateName = fullName(session.candidate);
  const editable = session.status === "scheduled";
  const isAdmin = user.actor === "admin";
  const conducts = isAdmin || isInterviewer;
  const organizes = isAdmin || session.position.owner.id === viewerId;
  const preparationHref = routes.positionPhase(
    session.position.id,
    session.phase.id,
  );
  const materialEmpty =
    session.checklist.length === 0 &&
    session.questions.length === 0 &&
    !session.exercise;

  return (
    <div className="flex flex-col">
      <SessionPageHeader
        step="Sessione"
        session={session}
        actions={
          user.actor !== "interviewer" && (
            <Link
              href={routes.application(session.applicationId)}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Vai alla candidatura
            </Link>
          )
        }
      />

      <div className="flex flex-col gap-4">
        <SessionStatusLine
          session={session}
          isInterviewer={isInterviewer}
          conducts={conducts}
          myFeedbackSubmitted={myFeedbackSubmitted}
          overdue={isSessionOverdue(session, new Date())}
        />

        <LegalReminder />

        <div className="gap-4 grid @5xl/page:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row flex-wrap justify-between items-start gap-3">
              <CardTitle>Quando e con chi</CardTitle>
              {editable && organizes && (
                <EditSessionButton
                  session={{
                    id: session.id,
                    scheduledAt: session.scheduledAt,
                    durationMinutes: session.durationMinutes,
                    meetingUrl: session.meetingUrl,
                    interviewerIds: session.interviewers.map((i) => i.userId),
                  }}
                  users={users}
                />
              )}
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <dl className="gap-x-4 gap-y-2 grid grid-cols-[auto_1fr] text-sm">
                <dt className="text-muted-foreground">Quando</dt>
                <dd>
                  {formatSessionDateTime(session.scheduledAt)} ·{" "}
                  {session.durationMinutes} minuti
                </dd>
                <dt className="text-muted-foreground">Riunione</dt>
                <dd className="break-all">
                  {session.meetingUrl ? (
                    <a
                      href={session.meetingUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary hover:underline"
                    >
                      Apri il link della riunione
                    </a>
                  ) : (
                    <span className="text-muted-foreground">
                      Nessun link{editable && organizes ? ": aggiungilo con Modifica" : ""}
                    </span>
                  )}
                </dd>
                <dt className="text-muted-foreground">Intervistatori</dt>
                <dd>
                  {peopleNames(
                    session.interviewers.map((i) => ({
                      id: i.userId,
                      name: i.name,
                    })),
                    user.id,
                  )}
                </dd>
                <dt className="text-muted-foreground">Responsabile</dt>
                <dd>{personName(session.position.owner, user.id)}</dd>
              </dl>
              <SessionSecondaryActions
                session={session}
                conducts={conducts}
                organizes={organizes}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Contatti e CV</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              <span>{candidateName}</span>
              {session.applicationForm.email && (
                <a
                  href={`mailto:${session.applicationForm.email}`}
                  className="text-primary hover:underline"
                >
                  {session.applicationForm.email}
                </a>
              )}
              {session.candidate.resumeUrl ? (
                <a
                  href={resumePublicUrl(session.candidate.resumeUrl)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary hover:underline"
                >
                  Apri il CV
                </a>
              ) : (
                <span className="text-muted-foreground">CV non caricato</span>
              )}
            </CardContent>
          </Card>
        </div>

        <SessionQuestionsEditor
          sessionId={session.id}
          items={session.personalizedQuestions}
          editable={editable}
          title={sessionQuestionsLabel(session.candidate.firstName)}
          cv={resumeSupport(session.candidate.resumeUrl)}
          shared={
            <WorkSection
              title={phaseQuestionsLabel(session.phase.name)}
              tone="shared"
              description="Materiale della fase, uguale per ogni candidato."
              action={
                <Link
                  href={preparationHref}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  <Pencil className="size-4" />
                  {materialEmpty
                    ? PHASE_PREPARATION_LINK.prepare
                    : PHASE_PREPARATION_LINK.edit}
                </Link>
              }
            >
              <section className="flex flex-col gap-1.5">
                <h3 className="font-display text-base font-semibold text-heading">
                  {SESSION_ITEM_GROUPS.questions}
                </h3>
                {session.questions.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    Nessuna domanda della fase.
                  </p>
                ) : (
                  <ol className="flex flex-col gap-2 pl-5 list-decimal marker:text-muted-foreground text-sm">
                    {session.questions.map((item) => (
                      <li key={item.id}>{item.text}</li>
                    ))}
                  </ol>
                )}
              </section>
              {materialEmpty ? (
                <p className="text-muted-foreground">
                  La fase non ha ancora materiale: la preparazione vale per
                  tutti i candidati di {session.phase.name}.
                </p>
              ) : (
                <>
                  <section className="flex flex-col gap-1.5">
                    <h3 className="font-display text-base font-semibold text-heading">
                      {SESSION_ITEM_GROUPS.checklist}
                    </h3>
                    {session.checklist.length === 0 ? (
                      <p className="text-muted-foreground">Nessuna voce.</p>
                    ) : (
                      <ol className="flex flex-col gap-2 pl-5 list-decimal marker:text-muted-foreground">
                        {session.checklist.map((item) => (
                          <li key={item.id}>{item.text}</li>
                        ))}
                      </ol>
                    )}
                  </section>
                  <section className="flex flex-col gap-1.5">
                    <h3 className="font-display text-base font-semibold text-heading">
                      Esercizio
                    </h3>
                    {session.exercise ? (
                      <div className="flex flex-col gap-1.5">
                        <p>
                          {session.exercise.title}
                          {session.exercise.regularQuestionCount > 0
                            ? ` · ${session.exercise.regularQuestionCount} domande`
                            : ""}
                          {session.exercise.timeLimit &&
                          session.exercise.regularQuestionCount > 0
                            ? ` · ${session.exercise.timeLimit} minuti`
                            : ""}
                          {session.exercise.codebase
                            ? ` · Codebase (${
                                session.exercise.codebase.archiveUrl
                                  ? "ZIP"
                                  : "Git"
                              }${
                                session.exercise.codebase.timeLimit
                                  ? `, ${session.exercise.codebase.timeLimit} min`
                                  : ""
                              })`
                            : ""}
                          . Si apre durante la call.
                        </p>
                        {session.exercise.codebase && (
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-medium">
                              {session.exercise.codebase.title}
                            </span>
                            {session.exercise.codebase.repositoryUrl &&
                              (isSafeHttpUrl(
                                session.exercise.codebase.repositoryUrl,
                              ) ? (
                                <a
                                  href={session.exercise.codebase.repositoryUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-primary hover:underline break-all"
                                >
                                  {session.exercise.codebase.repositoryUrl}
                                </a>
                              ) : (
                                <code className="font-mono break-all">
                                  {session.exercise.codebase.repositoryUrl}
                                </code>
                              ))}
                            {session.exercise.codebase.archiveUrl &&
                              isSafeHttpUrl(
                                session.exercise.codebase.archiveUrl,
                              ) && (
                                <a
                                  href={session.exercise.codebase.archiveUrl}
                                  download={
                                    session.exercise.codebase.archiveName ||
                                    true
                                  }
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-primary hover:underline"
                                >
                                  Scarica{" "}
                                  {session.exercise.codebase.archiveName ||
                                    "ZIP"}
                                  {formatArchiveSize(
                                    session.exercise.codebase.archiveSize,
                                  )
                                    ? ` (${formatArchiveSize(session.exercise.codebase.archiveSize)})`
                                    : ""}
                                </a>
                              )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-muted-foreground">
                        Nessun esercizio in questa fase.
                      </p>
                    )}
                  </section>
                </>
              )}
            </WorkSection>
          }
        />
      </div>
    </div>
  );
}
