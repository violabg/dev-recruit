import { PhaseStopBody } from "@/components/applications/phase-stop-body";
import { TriagePanel } from "@/components/applications/triage-panel";
import { getViewerId } from "@/lib/auth-server";
import { getApplicationDetail } from "@/lib/data/applications";
import { getActiveReasons } from "@/lib/data/reasons";
import { resumePublicUrl } from "@/lib/services/r2-storage";
import {
  buildApplicationStory,
  resolveOpenStops,
} from "@/lib/utils/application-story";
import { connection } from "next/server";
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
  await connection();
  const [{ tab }, detail, reasons, viewerId] = await Promise.all([
    searchParams,
    getApplicationDetail(id),
    getActiveReasons(),
    getViewerId(),
  ]);

  if (!detail) return null;

  // Only the responsible decides: anyone else sees who does
  const ownerName =
    detail.position.ownerId === viewerId ? null : detail.position.ownerName;

  const stops = buildApplicationStory(detail, new Date());
  const open = new Set(resolveOpenStops(tab, stops));

  return (
    <ol
      aria-label="Storia della candidatura"
      className="relative flex flex-col gap-3 before:absolute before:left-[11px] before:top-4 before:bottom-4 before:w-0.5 before:bg-border"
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
                applicationId={detail.id}
                positionId={detail.position.id}
                phase={phase}
                current={stop.state === "current"}
                reasons={reasons}
                viewerId={viewerId}
                ownerName={ownerName}
              />
            )}

            {stop.kind === "decision" && <DecisionStopBody params={params} />}
          </StoryStop>
        );
      })}
    </ol>
  );
}
