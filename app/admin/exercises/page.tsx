import { routes } from "@/lib/routes";
import { SECTIONS } from "@/components/dashboard/sections";
import {
  AdminListPage,
  type AdminListSearchParams,
  defineAdminList,
} from "@/components/admin/admin-list-page";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getExercises } from "@/lib/data/exercises";

const LIST = defineAdminList({
  title: "Esercizi",
  description: "Correggi titolo e tempo di un esercizio o eliminalo.",
  section: SECTIONS.adminExercises,
  search: "Cerca per titolo",
  load: async ({ search, page }) => {
    const { exercises: rows, ...pagination } = await getExercises({
      search: search ?? "",
      sort: "newest",
      filter: "all",
      page,
      pageSize: DEFAULT_PAGE_SIZE,
    });
    return { rows, pagination };
  },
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
  hrefFor: (exercise) => routes.admin.exercise(exercise.id),
  labelFor: (exercise) => exercise.title,
  emptyText: "Nessun esercizio trovato",
  itemLabels: ["esercizio", "esercizi"],
});

/** Administrators only: every exercise with its position and question count. */
export default function AdminExercisesPage({
  searchParams,
}: {
  searchParams: AdminListSearchParams;
}) {
  return <AdminListPage list={LIST} searchParams={searchParams} />;
}
