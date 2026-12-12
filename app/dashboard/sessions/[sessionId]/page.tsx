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
import { SessionActions } from "@/components/sessions/session-actions";
import { SessionQuestionsEditor } from "@/components/sessions/session-questions-editor";
import { EditSessionButton } from "@/components/sessions/edit-session-button";
import { SessionPageHeader } from "@/components/sessions/session-page-header";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth-server";
import {
  getSessionPreparation,
  hasSubmittedFeedback,
} from "@/lib/data/sessions";
import { getUserOptions } from "@/lib/data/users";
import { resumePublicUrl } from "@/lib/services/r2-storage";
import { formatArchiveSize, isSafeHttpUrl } from "@/lib/utils/codebase-url";
import { formatSessionDateTime } from "@/lib/utils/session-calendar";
import { Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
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
  await connection();

  const { sessionId } = await params;
  const [session, user, users] = await Promise.all([
    getSessionPreparation(sessionId),
    getCurrentUser(),
    getUserOptions(),
  ]);

  if (!session) notFound();

  const viewerId = user?.id ?? "";
  const isInterviewer = session.interviewers.some(
    (interviewer) => interviewer.userId === viewerId,
  );
  if (user?.actor === "interviewer" && !isInterviewer) notFound();
  const myFeedbackSubmitted =
    session.status === "completed" && isInterviewer
      ? await hasSubmittedFeedback(session.id, viewerId)
      : false;
  const candidateName = fullName(session.candidate);
  const editable = session.status === "scheduled";
  const preparationHref = routes.positionPhase(session.position.id, session.phase.id);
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
          <SessionActions
            session={session}
            currentUserId={viewerId}
            myFeedbackSubmitted={myFeedbackSubmitted}
            showApplicationLink={user?.actor !== "interviewer"}
          />
        }
      />

      <div className="flex flex-col gap-4">
        <LegalReminder />

        {editable && (
          <p className="rounded-lg border bg-card px-4 py-3 text-muted-foreground text-sm">
            {isInterviewer ? (
              <>
                Prima della call: rivedi CV e materiale, aggiungi eventuali
                domande su {session.candidate.firstName}, poi clicca{" "}
                <strong className="text-foreground">Inizia la sessione</strong>{" "}
                quando avvii la riunione.
              </>
            ) : (
              <>
                Sessione pianificata: usa{" "}
                <strong className="text-foreground">.ics</strong> o{" "}
                <strong className="text-foreground">Copia riepilogo</strong> in
                alto per inviare l&apos;invito a candidato e intervistatori.
              </>
            )}
          </p>
        )}

        <div className="gap-4 grid @5xl/page:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row flex-wrap justify-between items-start gap-3">
              <CardTitle>Quando e con chi</CardTitle>
              {editable && (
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
            <CardContent>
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
                      Nessun link{editable ? ": aggiungilo con Modifica" : ""}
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
                    user?.id ?? "",
                  )}
                </dd>
                <dt className="text-muted-foreground">Responsabile</dt>
                <dd>{personName(session.position.owner, user?.id ?? "")}</dd>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Candidato</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              <span>{candidateName}</span>
              <a
                href={`mailto:${session.applicationForm.email}`}
                className="text-primary hover:underline"
              >
                {session.applicationForm.email}
              </a>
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

        <Card>
          <CardHeader className="flex flex-row flex-wrap justify-between items-start gap-3">
            <div className="flex flex-col gap-1">
              <CardTitle>Materiale della fase</CardTitle>
              <CardDescription>
                Lo stesso per tutti i candidati di {session.phase.name}.
              </CardDescription>
            </div>
            {!materialEmpty && (
              <Link
                href={preparationHref}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <Pencil className="size-4" />
                {PHASE_PREPARATION_LINK.edit}
              </Link>
            )}
          </CardHeader>
          <CardContent className="flex flex-col gap-5 text-sm">
            {materialEmpty ? (
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-muted-foreground text-sm">
                  La fase non ha ancora materiale: la preparazione vale per
                  tutti i candidati di {session.phase.name}.
                </p>
                <Link
                  href={preparationHref}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  {PHASE_PREPARATION_LINK.prepare}
                </Link>
              </div>
            ) : (
              <>
                <section className="flex flex-col gap-1.5">
                  <h3 className="font-semibold">Checklist</h3>
                  {session.checklist.length === 0 ? (
                    <p className="text-muted-foreground">Nessuna voce.</p>
                  ) : (
                    <ol className="flex flex-col gap-1 pl-5 list-decimal">
                      {session.checklist.map((item) => (
                        <li key={item.id}>{item.text}</li>
                      ))}
                    </ol>
                  )}
                </section>
                <section className="flex flex-col gap-1.5">
                  <h3 className="font-semibold">Esercizio</h3>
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
                                  session.exercise.codebase.archiveName || true
                                }
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary hover:underline"
                              >
                                Scarica{" "}
                                {session.exercise.codebase.archiveName || "ZIP"}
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
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{SESSION_ITEM_GROUPS.questions}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <section className="flex flex-col gap-1.5">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <h3 className="font-semibold">
                  {phaseQuestionsLabel(session.phase.name)}
                </h3>
                <Link
                  href={preparationHref}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Modifica nella fase
                </Link>
              </div>
              {session.questions.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Nessuna domanda della fase.
                </p>
              ) : (
                <ol className="flex flex-col gap-1 pl-5 list-decimal text-sm">
                  {session.questions.map((item) => (
                    <li key={item.id}>{item.text}</li>
                  ))}
                </ol>
              )}
            </section>
            <section className="flex flex-col gap-1.5">
              <h3 className="font-semibold">
                {sessionQuestionsLabel(session.candidate.firstName)}
              </h3>
              <p className="text-muted-foreground text-sm">
                Solo per questa sessione, anche proposte dal CV.
                {!editable && " Si modificano finché la sessione non inizia."}
              </p>
              <SessionQuestionsEditor
                sessionId={session.id}
                items={session.personalizedQuestions}
                editable={editable}
              />
            </section>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
