import { formatLongDateTime } from "@/lib/utils/dates";
import { LegalReminder } from "@/components/sessions/legal-reminder";
import { SessionFeedbackForm } from "@/components/sessions/session-feedback-form";
import { SubmittedFeedbacks } from "@/components/sessions/submitted-feedbacks";
import { SessionPageHeader } from "@/components/sessions/session-page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth-server";
import { getSessionFeedbackPage } from "@/lib/data/sessions";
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
  const session = await getSessionFeedbackPage(sessionId, user?.id ?? "");

  if (!session) notFound();

  const my = session.myFeedback;

  return (
    <div className="flex flex-col gap-6">
      <SessionPageHeader step="Riscontri" session={session} />

      <LegalReminder />

      {!my ? (
        <p className="text-sm text-muted-foreground">
          La sessione non è ancora iniziata.
        </p>
      ) : my.status === "submitted" ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Il tuo riscontro</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              {my.exerciseOutcome && <span>Esito dell&apos;esercizio: {my.exerciseOutcome}</span>}
              <ul className="flex flex-col gap-1">
                {my.items
                  .filter((item) => item.checked || item.note)
                  .map((item) => (
                    <li key={item.id}>
                      {item.checked ? "✓ " : "• "}
                      {item.text}
                      {item.note ? ` — ${item.note}` : ""}
                    </li>
                  ))}
              </ul>
              {my.notes && <p className="whitespace-pre-wrap">{my.notes}</p>}
            </CardContent>
          </Card>

          {session.otherFeedbacks.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Riscontri degli altri intervistatori</CardTitle>
              </CardHeader>
              <CardContent>
                <SubmittedFeedbacks
                  feedbacks={session.otherFeedbacks.map((feedback, index) => ({
                    id: `other-${index}`,
                    interviewerName: feedback.interviewerName,
                    submittedAt: feedback.submittedAt,
                    notes: feedback.notes,
                    exerciseOutcome: feedback.exerciseOutcome,
                    practicalInfo: null,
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
      ) : session.isInterviewer ? (
        <SessionFeedbackForm
          sessionId={session.id}
          sessionStatus={session.status}
          hasExercise={session.exercise !== null}
          engagementType={session.position.engagementType}
          items={my.items}
          notes={my.notes}
          exerciseOutcome={my.exerciseOutcome}
          practicalInfo={my.practicalInfo}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          Non partecipi a questa sessione.
        </p>
      )}

      <p className="text-muted-foreground text-xs">
        {formatLongDateTime(session.scheduledAt)}
      </p>
    </div>
  );
}
