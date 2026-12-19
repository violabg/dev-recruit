import { routes } from "@/lib/routes";
import PageHeader from "@/components/page-header";
import {
  PositionOwnerFilter,
  PositionStatusFilter,
} from "@/components/positions/position-filters";
import { UrlSearchBar } from "@/components/url-filters";
import { buttonVariants } from "@/components/ui/button";

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { personName } from "@/components/people/person-label";
import { UrlPagination } from "@/components/ui/url-pagination";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getCurrentUser } from "@/lib/auth-server";
import { getPositions } from "@/lib/data/positions";
import { POSITION_STATUS_VALUES, type PositionStatus } from "@/lib/schemas";
import { Briefcase, Plus } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PositionsSkeleton, SearchPositionsSkeleton } from "./fallbacks";
import { PositionsTableClient } from "./positions-table-client";
import { parsePageParam } from "@/lib/data/pagination";

type PositionsSearchParams = Promise<{
  q?: string;
  status?: string;
  owner?: string;
  page?: string;
}>;

/** Absent or invalid → the open positions */
const normalizeStatus = (value?: string): PositionStatus | "all" => {
  if (value === "all") return "all";
  return (POSITION_STATUS_VALUES as readonly string[]).includes(value ?? "")
    ? (value as PositionStatus)
    : "open";
};

// Server component for positions page
export default async function PositionsPage({
  searchParams,
}: {
  searchParams: PositionsSearchParams;
}) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Posizioni"
        description="Posizioni aperte e percorsi di selezione"
        actionBtns={
          <Suspense fallback={null}>
            <NewPositionButton />
          </Suspense>
        }
      />
      <div className="flex items-center gap-4">
        <Suspense fallback={<SearchPositionsSkeleton />}>
          <UrlSearchBar param="q" placeholder="Cerca posizioni..." />
          <PositionStatusFilter />
          <OwnerFilterSlot />
        </Suspense>
      </div>
      <Suspense fallback={<PositionsSkeleton />}>
        <PositionsTable searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewPositionButton() {
  await connection();
  const user = await getCurrentUser();
  if (user?.actor === "interviewer") return null;

  return (
    <Link
      href={routes.newPosition()}
      className={buttonVariants({ variant: "default", size: "sm" })}
    >
      <Plus className="mr-1 size-4" />
      Nuova posizione
    </Link>
  );
}

async function OwnerFilterSlot() {
  await connection();
  const user = await getCurrentUser();
  if (user?.actor === "interviewer") return null;

  return <PositionOwnerFilter />;
}

const PositionsTable = async ({
  searchParams,
}: {
  searchParams: PositionsSearchParams;
}) => {
  const params = await searchParams;
  const query = params.q?.trim();
  const status = normalizeStatus(params.status);
  const page = parsePageParam(params.page);
  // The session is a request value: never read it while prerendering
  await connection();
  const user = await getCurrentUser();
  const viewerId = user?.id ?? "";
  const isInterviewer = user?.actor === "interviewer";
  const mine = !isInterviewer && params.owner === "mine" && viewerId !== "";

  const {
    positions,
    totalCount,
    currentPage,
    totalPages,
    hasNextPage,
    hasPrevPage,
  } = await getPositions({
    search: query,
    status,
    ownerId: mine ? viewerId : undefined,
    page,
    pageSize: DEFAULT_PAGE_SIZE,
  });

  return (
    <div className="flex flex-col gap-4">
      {positions && positions.length > 0 ? (
        <>
          <div className="border rounded-md">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Titolo</TableHead>
                  <TableHead>Stato</TableHead>
                  <TableHead>Responsabile</TableHead>
                  <TableHead>Livello</TableHead>
                  <TableHead>Competenze</TableHead>
                  <TableHead>Data Creazione</TableHead>
                  {!isInterviewer && (
                    <TableHead className="text-right">Azioni</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                <PositionsTableClient
                  showActions={!isInterviewer}
                  positions={positions.map((p) => ({
                    ...p,
                    ownerName: personName(p.owner, viewerId),
                    createdAt: p.createdAt.toISOString(),
                  }))}
                />
              </TableBody>
            </Table>
          </div>
          <UrlPagination
            pagination={{
              currentPage,
              totalPages,
              totalCount,
              hasNextPage,
              hasPrevPage,
            }}
            itemLabel="posizione"
            itemLabelPlural="posizioni"
          />
        </>
      ) : (
        <Empty className="border h-100">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Briefcase />
            </EmptyMedia>
            <EmptyTitle>
              {query || mine
                ? "Nessuna posizione trovata"
                : isInterviewer
                  ? "Nessuna posizione disponibile"
                  : "Nessuna posizione creata"}
            </EmptyTitle>
            <EmptyDescription>
              {query || mine
                ? "Prova a modificare i criteri di ricerca."
                : isInterviewer
                  ? "Al momento non ci sono posizioni in questo stato."
                  : "Non hai ancora creato posizioni. Crea la tua prima posizione per iniziare."}
            </EmptyDescription>
          </EmptyHeader>
          {!query && !isInterviewer && (
            <EmptyContent>
              <Link
                href={routes.newPosition()}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <Plus className="mr-1 size-4" />
                Crea posizione
              </Link>
            </EmptyContent>
          )}
        </Empty>
      )}
    </div>
  );
};
