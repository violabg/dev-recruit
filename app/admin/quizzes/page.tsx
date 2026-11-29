import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { AdminSearch } from "@/components/admin/admin-search";
import { AdminListTable } from "@/components/admin/admin-list-table";
import { AdminListSkeleton } from "@/components/admin/admin-list-skeleton";
import { UrlPagination } from "@/components/ui/url-pagination";
import { requireAdminPage } from "@/lib/auth-server";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getQuizzes } from "@/lib/data/quizzes";
import { sectionTrail } from "@/lib/utils/breadcrumbs";
import { connection } from "next/server";
import { Suspense } from "react";

type QuizzesSearchParams = Promise<{ search?: string; page?: string }>;

/** Administrators only: every test with its position and question count. */
async function QuizzesContent({
  searchParams,
}: {
  searchParams: QuizzesSearchParams;
}) {
  const params = await searchParams;
  await connection();
  await requireAdminPage();

  const search = params.search?.trim() ?? "";
  const page = Math.max(1, Math.floor(Number(params.page)) || 1);

  const data = await getQuizzes({
    search,
    sort: "newest",
    filter: "all",
    page,
    pageSize: DEFAULT_PAGE_SIZE,
  });

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title="Test"
        description="Correggi titolo e tempo di un test o eliminalo."
        breadcrumbs={sectionTrail(SECTIONS.adminQuizzes)}
      />
      <AdminSearch placeholder="Cerca per titolo" />
      <div className="flex flex-col gap-6">
        <AdminListTable
          rows={data.quizzes}
          hrefFor={(quiz) => `/admin/quizzes/${quiz.id}`}
          labelFor={(quiz) => quiz.title}
          emptyText="Nessun test trovato"
          columns={[
            { header: "Titolo", cell: (quiz) => quiz.title },
            {
              header: "Posizione",
              cell: (quiz) => quiz.positions?.title ?? "—",
            },
            {
              header: "Domande",
              cell: (quiz) => quiz.questionCount,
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
          itemLabel="test"
          itemLabelPlural="test"
        />
      </div>
    </div>
  );
}

export default function AdminQuizzesPage({
  searchParams,
}: {
  searchParams: QuizzesSearchParams;
}) {
  return (
    <Suspense
      fallback={
        <AdminListSkeleton
          title="Test"
          description="Correggi titolo e tempo di un test o eliminalo."
          columns={["Titolo", "Posizione", "Domande"]}
        />
      }
    >
      <QuizzesContent searchParams={searchParams} />
    </Suspense>
  );
}
