import { routes } from "@/lib/routes";
import { SECTIONS } from "@/components/dashboard/sections";
import { AdminListTable } from "@/components/admin/admin-list-table";
import {
  AdminListFallback,
  AdminListHeader,
  defineAdminList,
} from "@/components/admin/admin-list-page";
import { UrlPagination } from "@/components/ui/url-pagination";
import { requireAdminPage } from "@/lib/auth-server";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getExercises } from "@/lib/data/exercises";
import { connection } from "next/server";
import { Suspense } from "react";
import { parsePageParam } from "@/lib/data/pagination";

type ExercisesSearchParams = Promise<{ search?: string; page?: string }>;

const LIST = defineAdminList<Awaited<ReturnType<typeof getExercises>>["exercises"][number]>({
  title: "Esercizi",
  description: "Correggi titolo e tempo di un esercizio o eliminalo.",
  section: SECTIONS.adminExercises,
  search: "Cerca per titolo",
  columns: [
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
  ],
});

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
  const page = parsePageParam(params.page);

  const data = await getExercises({
    search,
    sort: "newest",
    filter: "all",
    page,
    pageSize: DEFAULT_PAGE_SIZE,
  });

  return (
    <div className="flex flex-col gap-6 w-full">
      <AdminListHeader list={LIST} />
      <div className="flex flex-col gap-6">
        <AdminListTable
          rows={data.exercises}
          hrefFor={(exercise) => routes.admin.exercise(exercise.id)}
          labelFor={(exercise) => exercise.title}
          emptyText="Nessun esercizio trovato"
          columns={LIST.columns}
        />
        <UrlPagination
          pagination={data}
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
    <Suspense fallback={<AdminListFallback list={LIST} />}>
      <ExercisesContent searchParams={searchParams} />
    </Suspense>
  );
}
