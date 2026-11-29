import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { AdminSearch } from "@/components/admin/admin-search";
import { AdminListTable } from "@/components/admin/admin-list-table";
import { AdminListSkeleton } from "@/components/admin/admin-list-skeleton";
import { UrlPagination } from "@/components/ui/url-pagination";
import { requireAdminPage } from "@/lib/auth-server";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getExercises } from "@/lib/data/exercises";
import { sectionTrail } from "@/lib/utils/breadcrumbs";
import { connection } from "next/server";
import { Suspense } from "react";

type ExercisesSearchParams = Promise<{ search?: string; page?: string }>;

/** Administrators only: every exercise with its position and question count. */
async function ExercisesContent({
  searchParams,
}: {
  searchParams: ExercisesSearchParams;
}) {
  const params = await searchParams;
  await connection();
  await requireAdminPage();

  const search = params.search?.trim() ?? "";
  const page = Math.max(1, Math.floor(Number(params.page)) || 1);

  const data = await getExercises({
    search,
    sort: "newest",
    filter: "all",
    page,
    pageSize: DEFAULT_PAGE_SIZE,
  });

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title="Esercizi"
        description="Correggi titolo e tempo di un esercizio o eliminalo."
        breadcrumbs={sectionTrail(SECTIONS.adminExercises)}
      />
      <AdminSearch placeholder="Cerca per titolo" />
      <div className="flex flex-col gap-6">
        <AdminListTable
          rows={data.exercises}
          hrefFor={(exercise) => `/admin/exercises/${exercise.id}`}
          labelFor={(exercise) => exercise.title}
          emptyText="Nessun esercizio trovato"
          columns={[
            { header: "Titolo", cell: (exercise) => exercise.title },
            {
              header: "Posizione",
              cell: (exercise) => exercise.positions?.title ?? "—",
            },
            {
              header: "Domande",
              cell: (exercise) => exercise.questionCount,
              alignRight: true,
            },
          ]}
        />
        <UrlPagination
          pagination={{
            currentPage: data.currentPage,
            totalPages: data.totalPages,
            totalCount: data.totalCount,
            hasNextPage: data.hasNextPage,
            hasPrevPage: data.hasPrevPage,
          }}
          itemLabel="esercizio"
          itemLabelPlural="esercizi"
        />
      </div>
    </div>
  );
}

export default function AdminExercisesPage({
  searchParams,
}: {
  searchParams: ExercisesSearchParams;
}) {
  return (
    <Suspense
      fallback={
        <AdminListSkeleton
          title="Esercizi"
          description="Correggi titolo e tempo di un esercizio o eliminalo."
          columns={["Titolo", "Posizione", "Domande"]}
        />
      }
    >
      <ExercisesContent searchParams={searchParams} />
    </Suspense>
  );
}
