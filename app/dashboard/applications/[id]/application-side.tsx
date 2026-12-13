import { routes } from "@/lib/routes";
import {
  PracticalInfoEditor,
  type ReportedPracticalInfo,
} from "@/components/applications/practical-info-editor";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth-server";
import { getApplicationFor } from "@/lib/data/applications";
import { viewerOf } from "@/lib/services/visibility";
import { resumePublicUrl } from "@/lib/services/r2-storage";
import Link from "next/link";
import { connection } from "next/server";

type Props = {
  params: Promise<{ id: string }>;
};

const fileNameOf = (url: string) => url.split("/").pop() ?? "CV";

/** Side column: contacts, practical information, the position. */
export async function ApplicationSide({ params }: Props) {
  const { id } = await params;
  await connection();
  const user = await getCurrentUser();
  const detail = await getApplicationFor(id, viewerOf(user));

  if (!detail) return null;

  const isInterviewer = detail.access === "interviewer";
  const { candidate, position } = detail;

  const reported: ReportedPracticalInfo[] =
    detail.access === "interviewer"
      ? []
      : detail.phases.flatMap((phase) =>
        phase.sessions.flatMap((session) =>
          session.feedbacks.flatMap((feedback) =>
            feedback.practicalInfo
              ? [{
                feedbackId: feedback.id,
                interviewerName: feedback.interviewerName,
                info: feedback.practicalInfo,
              }]
              : [],
          ),
        ),
      );

  return (
    <aside aria-label="Candidato" className="flex flex-[1_1_18rem] flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Contatti</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="gap-x-4 gap-y-2 grid grid-cols-[auto_1fr] text-sm">
            {detail.access !== "interviewer" && (
              <>
                <dt className="text-muted-foreground">Email</dt>
                <dd className="break-all">
                  <a
                    href={`mailto:${detail.candidate.email}`}
                    className="text-primary hover:underline"
                  >
                    {detail.candidate.email}
                  </a>
                </dd>
              </>
            )}
            <dt className="text-muted-foreground">CV</dt>
            <dd className="break-all">
              {candidate.resumeUrl ? (
                <a
                  href={resumePublicUrl(candidate.resumeUrl)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary hover:underline"
                >
                  {fileNameOf(candidate.resumeUrl)}
                </a>
              ) : (
                <span className="text-muted-foreground">CV non caricato</span>
              )}
            </dd>
          </dl>
          {detail.access !== "interviewer" && detail.candidate.doNotContact && (
            <div className="mt-3 flex flex-col gap-1 border-destructive/30 border-t pt-3 text-sm">
              <span className="font-medium text-destructive">
                Non ricontattare
              </span>
              {detail.candidate.doNotContactNote && (
                <span className="text-muted-foreground">
                  {detail.candidate.doNotContactNote}
                </span>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {detail.access !== "interviewer" && (
        <Card>
          <CardHeader>
            <CardTitle>Informazioni pratiche</CardTitle>
            <CardDescription>
              Valori ufficiali a cura del responsabile. Ciò che raccolgono gli
              intervistatori compare sotto, senza sovrascrivere questi campi.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PracticalInfoEditor
              applicationId={detail.id}
              initial={detail.practicalInfo}
              engagementType={detail.position.engagementType}
              reported={reported}
            />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Posizione</CardTitle>
        </CardHeader>
        <CardContent>
          <Link
            href={
              isInterviewer
                ? routes.position(position.id, "percorso")
                : routes.position(position.id)
            }
            className="text-primary text-sm hover:underline"
          >
            {position.title}
          </Link>
        </CardContent>
      </Card>
    </aside>
  );
}
