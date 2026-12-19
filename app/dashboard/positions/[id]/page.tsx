import { TabsContent } from "@/components/ui/tabs";
import { getCurrentUser } from "@/lib/auth-server";
import { getAllPositions, getPositionById } from "@/lib/data/positions";
import { connection } from "next/server";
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
import { PositionTabs, type PositionTab } from "./position-tabs";

type PositionParams = Promise<{ id: string }>;
type PositionSearchParams = Promise<{ tab?: string }>;

export async function generateStaticParams() {
  const positions = await getAllPositions();

  // Pre-render only the last 100 positions for faster builds
  return positions.slice(0, 100).map((position) => ({
    id: position.id,
  }));
}

export default async function PositionDetailPage({
  params,
  searchParams,
}: {
  params: PositionParams;
  searchParams: PositionSearchParams;
}) {
  return (
    <div className="flex flex-col gap-6">
      <Suspense fallback={<PositionHeaderSkeleton />}>
        <PositionHeader params={params} />
      </Suspense>

      <Suspense fallback={<PositionTabsSkeleton />}>
        <PositionTabsSection params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/** The tabs; the URL param `tab` chooses the one opened first. */
async function PositionTabsSection({
  params,
  searchParams,
}: {
  params: PositionParams;
  searchParams: PositionSearchParams;
}) {
  const { id } = await params;
  await connection();
  const [{ tab: rawTab }, position, user] = await Promise.all([
    searchParams,
    getPositionById(id),
    getCurrentUser(),
  ]);

  // The header already renders "Posizione non trovata": no tabs for a
  // position that does not exist
  if (!position) return null;

  // Independence view rule: an interviewer never sees the candidate board
  const isInterviewer = user?.actor === "interviewer";
  const tab: PositionTab = isInterviewer
    ? rawTab === "dettagli"
      ? "dettagli"
      : "percorso"
    : rawTab === "dettagli" || rawTab === "percorso"
      ? rawTab
      : "candidati";

  return (
    <PositionTabs tab={tab} showCandidates={!isInterviewer}>
      {!isInterviewer && (
        <TabsContent value="candidati" className="flex flex-col gap-4 pt-4">
          <Suspense fallback={<PositionSelectionSkeleton />}>
            <Selection params={params} />
          </Suspense>
        </TabsContent>
      )}
      <TabsContent value="percorso" className="flex flex-col gap-4 pt-4">
        <Suspense fallback={<PositionPathSkeleton />}>
          <PositionPathContent params={params} />
        </Suspense>
      </TabsContent>
      <TabsContent value="dettagli" className="flex flex-col gap-4 pt-4">
        <Suspense fallback={<PositionDetailsSkeleton />}>
          <PositionDetailsContent params={params} />
        </Suspense>
      </TabsContent>
    </PositionTabs>
  );
}
