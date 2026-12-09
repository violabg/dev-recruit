import { routes } from "@/lib/routes";
import { PracticalInfoEditor } from "@/components/applications/practical-info-editor";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth-server";
import { getApplicationDetail } from "@/lib/data/applications";
import { resumePublicUrl } from "@/lib/services/r2-storage";
import type { PracticalInfo } from "@/lib/schemas";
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
  const [detail, user] = await Promise.all([
    getApplicationDetail(id),
    getCurrentUser(),
  ]);

  if (!detail) return null;

  const isInterviewer = user?.actor === "interviewer";
  const { candidate, position } = detail;

  const reported: PracticalInfo[] = isInterviewer
    ? []
    : detail.phases.flatMap((phase) =>
        phase.sessions.flatMap((session) =>
          session.feedbacks.flatMap((feedback) =>
            feedback.practicalInfo ? [feedback.practicalInfo] : [],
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
            <dt className="text-muted-foreground">Email</dt>
            <dd className="break-all">
              <a
                href={`mailto:${candidate.email}`}
                className="text-primary hover:underline"
              >
                {candidate.email}
              </a>
            </dd>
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
          {!isInterviewer && candidate.doNotContact && (
            <div className="mt-3 flex flex-col gap-1 border-destructive/30 border-t pt-3 text-sm">
              <span className="font-medium text-destructive">
                Non ricontattare
              </span>
              {candidate.doNotContactNote && (
                <span className="text-muted-foreground">
                  {candidate.doNotContactNote}
                </span>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {!isInterviewer && (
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
              engagementType={position.engagementType}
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
