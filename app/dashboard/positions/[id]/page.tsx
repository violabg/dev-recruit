import { SectionErrorBoundary } from "@/components/section-error-boundary";
import { TabsContent } from "@/components/ui/tabs";
import { requireViewer } from "@/lib/auth-server";
import { getAllPositions, getPositionById } from "@/lib/data/positions";
import { Suspense } from "react";
import Selection from "./components/selection";
import {
  PositionDetailsSkeleton,
  PositionHeaderSkeleton,
  PositionPathSkeleton,
  PositionSelectionSkeleton,
  PositionTabsSkeleton,
} from "./fallbacks";
import { PositionDetailsContent } from "./position-details-content";
import { PositionHeader } from "./position-header";
import { PositionPathContent } from "./position-path-content";
import { PositionTabs } from "./position-tabs";

type PositionParams = Promise<{ id: string }>;

export async function generateStaticParams() {
  const positions = await getAllPositions();

  // Pre-render only the last 100 positions for faster builds
  return positions.slice(0, 100).map((position) => ({
    id: position.id,
  }));
}

export default function PositionDetailPage({
  params,
}: {
  params: PositionParams;
}) {
  return (
    <div className="flex flex-col gap-6">
      <Suspense fallback={<PositionHeaderSkeleton />}>
        <PositionHeader params={params} />
      </Suspense>

      <Suspense fallback={<PositionTabsSkeleton />}>
        <PositionTabsSection params={params} />
      </Suspense>
    </div>
  );
}

/** The tabs of the viewer; `PositionTabs` opens the one in the URL. */
async function PositionTabsSection({ params }: { params: PositionParams }) {
  const { id } = await params;
  const [position, user] = await Promise.all([
    getPositionById(id),
    requireViewer(),
  ]);

  // The header already renders "Posizione non trovata": no tabs for a
  // position that does not exist
  if (!position) return null;

  // Independence view rule: an interviewer never sees the candidate board
  const isInterviewer = user.actor === "interviewer";

  return (
    <PositionTabs showCandidates={!isInterviewer}>
      {!isInterviewer && (
        <TabsContent value="candidati" className="flex flex-col gap-4 pt-4">
          <SectionErrorBoundary title="Candidati non disponibili">
            <Suspense fallback={<PositionSelectionSkeleton />}>
              <Selection params={params} />
            </Suspense>
          </SectionErrorBoundary>
        </TabsContent>
      )}
      <TabsContent value="percorso" className="flex flex-col gap-4 pt-4">
        <SectionErrorBoundary title="Percorso non disponibile">
          <Suspense fallback={<PositionPathSkeleton />}>
            <PositionPathContent params={params} />
          </Suspense>
        </SectionErrorBoundary>
      </TabsContent>
      <TabsContent value="dettagli" className="flex flex-col gap-4 pt-4">
        <SectionErrorBoundary title="Dettagli non disponibili">
          <Suspense fallback={<PositionDetailsSkeleton />}>
            <PositionDetailsContent params={params} />
          </Suspense>
        </SectionErrorBoundary>
      </TabsContent>
    </PositionTabs>
  );
}
