import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { QuizAdminForm } from "@/components/admin/quiz-admin-form";
import { DeleteWithConfirm } from "@/components/ui/delete-with-confirm";
import { buttonVariants } from "@/components/ui/button";
import { adminDeleteQuizAction } from "@/lib/actions/admin/entities";
import { requireAdminPage } from "@/lib/auth-server";
import { getQuizById } from "@/lib/data/quizzes";
import { sectionTrail } from "@/lib/utils/breadcrumbs";
import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type QuizPageProps = { params: Promise<{ id: string }> };

/**
 * Administrators only: title and time limit of a test, its questions and the
 * link to the editor. Question content is written only by the editor.
 */
async function QuizContent({ params }: QuizPageProps) {
  const { id } = await params;
  await connection();
  await requireAdminPage();

  const quiz = await getQuizById(id);
  if (!quiz) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title={quiz.title}
        description={quiz.position?.title}
        breadcrumbs={sectionTrail(SECTIONS.adminQuizzes, {
          label: quiz.title,
        })}
        actionBtns={
          <>
            <Link
              href={`/dashboard/quizzes/${quiz.id}/edit` as never}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Modifica le domande
            </Link>
            <DeleteWithConfirm
              deleteAction={adminDeleteQuizAction.bind(null, quiz.id)}
              title="Elimina il test?"
              description="Elimina il test con le sue domande collegate e i test inviati."
              label="Elimina test"
              successMessage="Test eliminato"
              variant="outline"
            />
          </>
        }
      />
      <QuizAdminForm
        quiz={{ id: quiz.id, title: quiz.title, timeLimit: quiz.timeLimit }}
      />
      <section className="flex flex-col gap-3">
        <h2 className="font-semibold text-heading text-base">Domande</h2>
        {quiz.questions.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nessuna domanda</p>
        ) : (
          <ol className="flex flex-col gap-2 list-decimal list-inside">
            {quiz.questions.map((question, index) => (
              <li key={question.dbId ?? index}>
                <Link
                  href={`/admin/questions/${question.dbId}` as never}
                  className="text-sm hover:underline"
                >
                  {question.question}
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

export default function AdminQuizPage(props: QuizPageProps) {
  return (
    <Suspense fallback={null}>
      <QuizContent {...props} />
    </Suspense>
  );
}
