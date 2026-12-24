import { routes } from "@/lib/routes";
import { SECTIONS } from "@/components/dashboard/sections";
import {
  AdminListPage,
  type AdminListSearchParams,
  defineAdminList,
} from "@/components/admin/admin-list-page";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getQuestionsPage } from "@/lib/data/questions";
import { getQuestionTypeLabel } from "@/lib/utils/exercise-form-utils";

/** First characters of a question text, for the admin list. */
function shortQuestion(text: string): string {
  return text.length > 80 ? `${text.slice(0, 80)}…` : text;
}

const LIST = defineAdminList({
  title: "Domande",
  description: "Le domande condivise tra gli esercizi.",
  section: SECTIONS.adminQuestions,
  search: "Cerca per testo",
  load: async ({ search, page }) => {
    const { questions: rows, ...pagination } = await getQuestionsPage({
      search,
      page,
      pageSize: DEFAULT_PAGE_SIZE,
    });
    return { rows, pagination };
  },
  columns: [
    {
      header: "Domanda",
      cell: (question) => shortQuestion(question.question),
    },
    {
      header: "Tipo",
      cell: (question) => getQuestionTypeLabel(question.type),
    },
    {
      header: "Esercizi",
      cell: (question) => question.exerciseCount,
      alignRight: true,
    },
    {
      header: "Preferita",
      cell: (question) => (question.isFavorite ? "Sì" : "No"),
    },
  ],
  hrefFor: (question) => routes.admin.question(question.id),
  labelFor: (question) => shortQuestion(question.question),
  emptyText: "Nessuna domanda trovata",
  itemLabels: ["domanda", "domande"],
});

/** Administrators only: the question library with the number of exercises. */
export default function AdminQuestionsPage({
  searchParams,
}: {
  searchParams: AdminListSearchParams;
}) {
  return <AdminListPage list={LIST} searchParams={searchParams} />;
}
