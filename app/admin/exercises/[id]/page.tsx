import { routes } from "@/lib/routes";
import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { ExerciseAdminForm } from "@/components/admin/exercise-admin-form";
import { CorrectionConfirm } from "@/components/admin/correction-confirm";
import { buttonVariants } from "@/components/ui/button";
import { adminDeleteExerciseAction } from "@/lib/actions/admin/entities";
import { requireAdminPage } from "@/lib/auth-server";
import { getExerciseById } from "@/lib/data/exercises";
import { sectionTrail } from "@/components/breadcrumbs";
import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type ExercisePageProps = { params: Promise<{ id: string }> };

/**
 * Administrators only: title and time limit of an exercise, its questions and the
 * link to the editor. Question content is written only by the editor.
 */
async function ExerciseContent({ params }: ExercisePageProps) {
  const { id } = await params;
  await connection();
  await requireAdminPage();

  const exercise = await getExerciseById(id);
  if (!exercise) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title={exercise.title}
        description={exercise.position?.title}
        breadcrumbs={sectionTrail(SECTIONS.adminExercises, {
          label: exercise.title,
        })}
        actionBtns={
          <>
            <Link
              href={routes.exerciseEdit(exercise.id)}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Modifica le domande
            </Link>
            <CorrectionConfirm
              action={adminDeleteExerciseAction.bind(null, exercise.id)}
              title="Elimina l'esercizio?"
              description="Elimina l'esercizio con le sue domande collegate e i suoi svolgimenti."
              label="Elimina esercizio"
              successMessage="Esercizio eliminato"
              variant="destructive"
              destructive
            />
          </>
        }
      />
      <ExerciseAdminForm
        exercise={{ id: exercise.id, title: exercise.title, timeLimit: exercise.timeLimit }}
      />
      <section className="flex flex-col gap-3">
        <h2 className="font-semibold text-heading text-base">Domande</h2>
        {exercise.questions.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nessuna domanda</p>
        ) : (
          <ol className="flex flex-col gap-2 list-decimal list-inside">
            {exercise.questions.map((question, index) => (
              <li key={question.dbId ?? index}>
                <Link
                  href={routes.admin.question(question.dbId ?? "")}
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

export default function AdminExercisePage(props: ExercisePageProps) {
  return (
    <Suspense fallback={null}>
      <ExerciseContent {...props} />
    </Suspense>
  );
}
