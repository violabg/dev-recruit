import { PhaseStopBody } from "@/components/applications/phase-stop-body";
import { TriagePanel } from "@/components/applications/triage-panel";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Timeline } from "@/components/ui/timeline";
import { requireViewer } from "@/lib/auth-server";
import { getApplicationFor } from "@/lib/data/applications";
import { viewerOf } from "@/lib/services/visibility";
import { getActiveReasons } from "@/lib/data/reasons";
import { SESSION_STATUS_PRESENTATION } from "@/lib/presentation/session";
import { routes } from "@/lib/routes";
import { resumePublicUrl } from "@/lib/services/r2-storage";
import {
  buildApplicationStory,
  resolveOpenStops,
} from "@/lib/utils/application-story";
import { formatLongDateTime } from "@/lib/utils/dates";
import Link from "next/link";
import { io } from "next/cache";
import { ApplicationFollowUps } from "./application-follow-ups";
import { DecisionStopBody } from "./decision-tab";
import { StoryStop } from "./story-stop";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
};

/**
 * Vertical story of the application: triage, one stop per phase of the path,
 * the final decision. The current stop is open and holds the page's single
 * primary action.
 */
export async function ApplicationStory({ params, searchParams }: Props) {
  const { id } = await params;
  const [{ tab }, reasons, user] = await Promise.all([
    searchParams,
    getActiveReasons(),
    requireViewer(),
  ]);
  const detail = await getApplicationFor(id, viewerOf(user));

  if (!detail) return null;

  const viewerId = user.id;

  // An interviewer reads only their own sessions: never triage, phase
  // outcomes, feedbacks, reasons or decisions
  if (detail.access === "interviewer") {
    const mySessions = detail.sessions;

    return (
      <Card>
        <CardHeader>
          <CardTitle>Le tue sessioni</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {mySessions.length === 0 ? (
            <>
              <p className="text-muted-foreground text-sm">
                Non partecipi a nessuna sessione di questa candidatura.
              </p>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={routes.home()}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Le mie azioni
                </Link>
                <Link
                  href={routes.position(detail.position.id, "percorso")}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Percorso della posizione
                </Link>
              </div>
            </>
          ) : (
            <ul className="flex flex-col gap-2">
              {mySessions.map((session, index) => {
                const status = SESSION_STATUS_PRESENTATION[session.status];
                return (
                  <li
                    key={session.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{session.phaseName}</span>
                      <Badge className={status.badge}>{status.label}</Badge>
                      <span className="text-muted-foreground">
                        {formatLongDateTime(session.scheduledAt)}
                      </span>
                    </div>
                    <Link
                      href={routes.session(session.id)}
                      className={buttonVariants({
                        variant: index === 0 ? "default" : "outline",
                        size: "sm",
                      })}
                    >
                      Apri la sessione
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    );
  }

  // Only the responsible decides: anyone else sees who does
  const ownerName =
    detail.position.ownerId === viewerId ? null : detail.position.ownerName;
  const organizes = ownerName === null || user.actor === "admin";

  await io();
  const stops = buildApplicationStory(detail, new Date());
  const open = new Set(resolveOpenStops(tab, stops));

  const story = (
    <Timeline
      aria-label="Storia della candidatura"
      className="before:absolute before:left-[11px] before:top-4 before:bottom-4 before:w-0.5 before:bg-border"
    >
      {stops.map((stop) => {
        const phase =
          stop.applicationPhaseId !== undefined
            ? detail.phases.find(
                (row) =>
                  row.applicationPhaseId === stop.applicationPhaseId,
              )
            : undefined;

        return (
          <StoryStop
            key={stop.key}
            stop={stop}
            defaultOpen={open.has(stop.key)}
          >
            {stop.kind === "triage" && (
              <TriagePanel
                positionTitle={detail.position.title}
                applicationId={detail.id}
                positionId={detail.position.id}
                candidate={detail.candidate}
                triage={detail.triage}
                resumeEvaluation={detail.resumeEvaluation}
                reasons={reasons}
                current={stop.state === "current"}
                resumeHref={
                  detail.candidate.resumeUrl
                    ? resumePublicUrl(detail.candidate.resumeUrl)
                    : null
                }
                doNotContact={detail.candidate.doNotContact}
                doNotContactNote={detail.candidate.doNotContactNote}
                ownerName={ownerName}
                hasPhases={
                  detail.phases.length + detail.futurePhases.length > 0
                }
              />
            )}

            {stop.kind === "phase" && phase && (
              <PhaseStopBody
                applicationLabel={`${detail.candidate.firstName} ${detail.candidate.lastName} · ${detail.position.title}`}
                applicationId={detail.id}
                positionId={detail.position.id}
                phase={phase}
                current={stop.state === "current"}
                reasons={reasons}
                viewerId={viewerId}
                ownerName={ownerName}
                organizes={organizes}
                nextPhaseName={detail.futurePhases[0]?.name ?? null}
                engagementType={detail.position.engagementType}
              />
            )}

            {stop.kind === "decision" && (
              <DecisionStopBody params={params} ownerName={ownerName} />
            )}
          </StoryStop>
        );
      })}
    </Timeline>
  );
  if (!organizes) return story;

  return (
    <div className="flex flex-col gap-4">
      <ApplicationFollowUps detail={detail} />
      {story}
    </div>
  );
}
