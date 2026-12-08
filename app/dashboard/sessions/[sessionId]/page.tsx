import { peopleNames, personName } from "@/components/people/person-label";
import { LegalReminder } from "@/components/sessions/legal-reminder";
import { SessionActions } from "@/components/sessions/session-actions";
import { SessionQuestionsEditor } from "@/components/sessions/session-questions-editor";
import PageHeader from "@/components/page-header";
import { EditSessionButton } from "@/components/sessions/edit-session-button";
import { SessionSteps } from "@/components/sessions/session-steps";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth-server";
import { getSessionPreparation } from "@/lib/data/sessions";
import { getUserOptions } from "@/lib/data/users";
import { resumePublicUrl } from "@/lib/services/r2-storage";
import { sessionTrail } from "@/lib/utils/breadcrumbs";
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

  const candidateName = `${session.candidate.firstName} ${session.candidate.lastName}`.trim();
  const editable = session.status === "scheduled";
  const preparationHref = `/dashboard/positions/${session.position.id}/phases/${session.phase.id}`;

  return (
    <div className="flex flex-col">
      <PageHeader
        title={`Sessione · ${candidateName}`}
        description={`${session.position.title} · ${session.phase.name}`}
        breadcrumbs={sessionTrail({
          sessionId,
          positionId: session.position.id,
          positionTitle: session.position.title,
          phaseName: session.phase.name,
        })}
        actionBtns={
          <SessionActions session={session} currentUserId={user?.id ?? ""} />
        }
      >
        <SessionSteps sessionId={session.id} status={session.status} />
      </PageHeader>

      <div className="flex flex-col gap-4">
        <LegalReminder />

        <div className="gap-4 grid lg:grid-cols-2">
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
            {user?.actor === "owner" && (
              <Link
                href={preparationHref as never}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <Pencil className="size-4" />
                Modifica la preparazione
              </Link>
            )}
          </CardHeader>
          <CardContent className="flex flex-col gap-5 text-sm">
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
              <h3 className="font-semibold">Domande</h3>
              {session.questions.length === 0 ? (
                <p className="text-muted-foreground">Nessuna domanda.</p>
              ) : (
                <ol className="flex flex-col gap-1 pl-5 list-decimal">
                  {session.questions.map((item) => (
                    <li key={item.id}>{item.text}</li>
                  ))}
                </ol>
              )}
            </section>
            <section className="flex flex-col gap-1.5">
              <h3 className="font-semibold">Esercizio</h3>
              {session.exercise ? (
                <p>
                  {session.exercise.title} · {session.exercise.questionCount} domande
                  {session.exercise.timeLimit
                    ? ` · ${session.exercise.timeLimit} minuti`
                    : ""}
                  . Si apre durante la call.
                </p>
              ) : (
                <p className="text-muted-foreground">
                  Nessun esercizio in questa fase.
                </p>
              )}
            </section>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Domande per {session.candidate.firstName}</CardTitle>
            <CardDescription>
              Solo per questa sessione, anche proposte dal CV.
              {!editable && " Si modificano finché la sessione non inizia."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <SessionQuestionsEditor
              sessionId={session.id}
              items={session.personalizedQuestions}
              editable={editable}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
