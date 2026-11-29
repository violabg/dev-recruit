import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { AdminSearch } from "@/components/admin/admin-search";
import { AdminListTable } from "@/components/admin/admin-list-table";
import { AdminListSkeleton } from "@/components/admin/admin-list-skeleton";
import { UrlPagination } from "@/components/ui/url-pagination";
import { requireAdminPage } from "@/lib/auth-server";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getQuestionsPage } from "@/lib/data/questions";
import { sectionTrail } from "@/lib/utils/breadcrumbs";
import { getQuestionTypeLabel } from "@/lib/utils/exercise-form-utils";
import { connection } from "next/server";
import { Suspense } from "react";

type QuestionsSearchParams = Promise<{ search?: string; page?: string }>;

/** First characters of a question text, for the admin list. */
function shortQuestion(text: string): string {
  return text.length > 80 ? `${text.slice(0, 80)}…` : text;
}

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
  const page = Math.max(1, Math.floor(Number(params.page)) || 1);

  const data = await getQuestionsPage({ search, page, pageSize: DEFAULT_PAGE_SIZE });

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title="Domande"
        description="Le domande condivise tra gli esercizi."
        breadcrumbs={sectionTrail(SECTIONS.adminQuestions)}
      />
      <AdminSearch placeholder="Cerca per testo" />
      <div className="flex flex-col gap-6">
        <AdminListTable
          rows={data.questions}
          hrefFor={(question) => `/admin/questions/${question.id}`}
          labelFor={(question) => shortQuestion(question.question)}
          emptyText="Nessuna domanda trovata"
          columns={[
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
    <Suspense
      fallback={
        <AdminListSkeleton
          title="Domande"
          description="Le domande condivise tra gli esercizi."
          columns={["Domanda", "Tipo", "Esercizi", "Preferita"]}
        />
      }
    >
      <QuestionsContent searchParams={searchParams} />
    </Suspense>
  );
}
