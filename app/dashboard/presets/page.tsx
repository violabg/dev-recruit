import { connection } from "next/server";
import PageHeader from "@/components/page-header";
import { PresetsClient } from "@/components/presets/presets-client";
import { buttonVariants } from "@/components/ui/button";

import { Card, CardContent } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { UrlPagination } from "@/components/ui/url-pagination";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getPresetsData } from "@/lib/data/presets";
import { type Preset } from "@/lib/data/presets";
import { Plus, Settings2 } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser, isAdmin } from "@/lib/auth-server";
import { PresetsListSkeleton } from "./fallbacks";
import { parsePageParam } from "@/lib/data/pagination";
import { UrlSearchBar } from "@/components/url-filters";

type PresetsSearchParams = Promise<{
  search?: string;
  page?: string;
}>;

async function PresetsContent({
  searchParams,
}: {
  searchParams: PresetsSearchParams;
}) {
  const params = await searchParams;
  const search = params.search?.trim();
  const page = parsePageParam(params.page);

  const {
    presets,
    totalCount,
    currentPage,
    totalPages,
    hasNextPage,
    hasPrevPage,
  } = await getPresetsData({
    search,
    page,
    pageSize: DEFAULT_PAGE_SIZE,
  });
  // The session is a request value: never read it while prerendering
  await connection();
  const canManage = isAdmin(await getCurrentUser());

  return (
    <>
      {presets.length === 0 ? (
        <Card>
          <CardContent className="py-6">
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Settings2 />
                </EmptyMedia>
                <EmptyTitle>
                  {search ? "Nessun preset trovato" : "Nessun preset ancora"}
                </EmptyTitle>
                <EmptyDescription>
                  {search
                    ? `Nessun preset trovato per "${search}". Prova a modificare i criteri di ricerca.`
                    : "Non hai ancora creato preset. Crea il tuo primo preset per iniziare."}
                </EmptyDescription>
              </EmptyHeader>
              {!search && (
                <EmptyContent>
                  <Link
                    href="/dashboard/presets/new"
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    <Plus className="mr-1 size-4" />
                    Nuovo preset
                  </Link>
                </EmptyContent>
              )}
            </Empty>
          </CardContent>
        </Card>
      ) : (
        <>
          <PresetsClient presets={presets as Preset[]} canManage={canManage} />
          <UrlPagination
            pagination={{
              currentPage,
              totalPages,
              totalCount,
              hasNextPage,
              hasPrevPage,
            }}
            itemLabel="preset"
            itemLabelPlural="preset"
          />
        </>
      )}
    </>
  );
}

export default async function PresetsPage({
  searchParams,
}: {
  searchParams: PresetsSearchParams;
}) {
  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title="Preset"
        description="Ricette riutilizzabili per generare domande AI negli esercizi delle fasi"
        actionBtns={
          <Link
            href="/dashboard/presets/new"
            className={buttonVariants({ variant: "default", size: "sm" })}
          >
            <Plus className="mr-1 size-4" />
            Nuovo preset
          </Link>
        }
      />
      <div className="flex flex-col gap-6">
        <UrlSearchBar placeholder="Cerca preset per nome, etichetta o tag..." />
        <Suspense fallback={<PresetsListSkeleton />}>
          <PresetsContent searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
