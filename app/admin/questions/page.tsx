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
import { getQuestionsPage } from "@/lib/data/questions";
import { getQuestionTypeLabel } from "@/lib/utils/exercise-form-utils";
import { connection } from "next/server";
import { Suspense } from "react";
import { parsePageParam } from "@/lib/data/pagination";

type QuestionsSearchParams = Promise<{ search?: string; page?: string }>;

/** First characters of a question text, for the admin list. */
function shortQuestion(text: string): string {
  return text.length > 80 ? `${text.slice(0, 80)}…` : text;
}

const LIST = defineAdminList<Awaited<ReturnType<typeof getQuestionsPage>>["questions"][number]>({
  title: "Domande",
  description: "Le domande condivise tra gli esercizi.",
  section: SECTIONS.adminQuestions,
  search: "Cerca per testo",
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
});

/** Administrators only: the question library with the number of exercises. */
async function QuestionsContent({
  searchParams,
}: {
  searchParams: QuestionsSearchParams;
}) {
  const params = await searchParams;
  await connection();
  await requireAdminPage();

  const search = params.search?.trim();
  const page = parsePageParam(params.page);

  const data = await getQuestionsPage({ search, page, pageSize: DEFAULT_PAGE_SIZE });

  return (
    <div className="flex flex-col gap-6 w-full">
      <AdminListHeader list={LIST} />
      <div className="flex flex-col gap-6">
        <AdminListTable
          rows={data.questions}
          hrefFor={(question) => routes.admin.question(question.id)}
          labelFor={(question) => shortQuestion(question.question)}
          emptyText="Nessuna domanda trovata"
          columns={LIST.columns}
        />
        <UrlPagination
          pagination={data}
          itemLabel="domanda"
          itemLabelPlural="domande"
        />
      </div>
    </div>
  );
}

export default function AdminQuestionsPage({
  searchParams,
}: {
  searchParams: QuestionsSearchParams;
}) {
  return (
    <Suspense fallback={<AdminListFallback list={LIST} />}>
      <QuestionsContent searchParams={searchParams} />
    </Suspense>
  );
}
