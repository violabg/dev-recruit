import { routes } from "@/lib/routes";
import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { CorrectionConfirm } from "@/components/admin/correction-confirm";
import { buttonVariants } from "@/components/ui/button";
import { adminDeleteQuestionAction } from "@/lib/actions/admin/entities";
import { requireAdminPage } from "@/lib/auth-server";
import { getQuestionAdminDetail } from "@/lib/data/questions";
import { sectionTrail } from "@/components/breadcrumbs";
import { formatArchiveSize, isSafeHttpUrl } from "@/lib/utils/codebase-url";
import { getQuestionTypeLabel } from "@/lib/utils/exercise-form-utils";
import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type QuestionPageProps = { params: Promise<{ id: string }> };

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="font-medium text-muted-foreground text-sm">{label}</dt>
      <dd className="whitespace-pre-wrap text-sm">{value}</dd>
    </div>
  );
}

/**
 * Administrators only: a read-only view of a question and the links to the
 * exercises that contain it. Question content is edited only by the exercise editor.
 */
async function QuestionContent({ params }: QuestionPageProps) {
  const { id } = await params;
  await connection();
  await requireAdminPage();

  const question = await getQuestionAdminDetail(id);
  if (!question) {
    notFound();
  }

  const data = question.data;

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title={question.question.length > 80
          ? `${question.question.slice(0, 80)}…`
          : question.question}
        description={`${getQuestionTypeLabel(question.type)} · ${question.exerciseCount} ${question.exerciseCount === 1 ? "esercizio" : "esercizi"}`}
        breadcrumbs={sectionTrail(SECTIONS.adminQuestions, {
          label: question.question.length > 80
            ? `${question.question.slice(0, 80)}…`
            : question.question,
        })}
        actionBtns={
          <CorrectionConfirm
            action={adminDeleteQuestionAction.bind(null, question.id)}
            title="Elimina la domanda?"
            description="La domanda esce da ogni esercizio che la contiene."
            label="Elimina domanda"
            successMessage="Domanda eliminata"
            variant="destructive"
            destructive
          />
        }
      />

      <section className="flex flex-col gap-4 p-4 border rounded-lg">
        <h2 className="font-semibold text-heading text-base">Domanda</h2>
        <dl className="gap-4 grid grid-cols-1 @3xl/page:grid-cols-2">
          <Field label="Testo" value={data.question} />
          <Field label="Tipo" value={getQuestionTypeLabel(data.type)} />
          <Field
            label="Preferita"
            value={data.isFavorite ? "Sì" : "No"}
          />
          <Field
            label="Parole chiave"
            value={
              data.keywords && data.keywords.length > 0
                ? data.keywords.join(", ")
                : "—"
            }
          />
          <Field label="Spiegazione" value={data.explanation ?? "—"} />
          {data.options && data.options.length > 0 && (
            <Field
              label="Opzioni"
              value={data.options
                .map(
                  (option, index) =>
                    `${index + 1}. ${option}${
                      index === data.correctAnswer ? " (corretta)" : ""
                    }`,
                )
                .join("\n")}
            />
          )}
          <Field label="Risposta di esempio" value={data.sampleAnswer ?? "—"} />
          <Field label="Snippet di codice" value={data.codeSnippet ?? "—"} />
          <Field
            label="Soluzione di esempio"
            value={data.sampleSolution ?? "—"}
          />
          <Field label="Linguaggio" value={data.language ?? "—"} />
          {data.type === "codebase" && (
            <>
              <Field
                label="URL repository Git"
                value={data.repositoryUrl ?? "—"}
              />
              <div className="flex flex-col gap-1">
                <dt className="font-medium text-muted-foreground text-sm">
                  Archivio ZIP
                </dt>
                <dd className="text-sm">
                  {data.archiveUrl && isSafeHttpUrl(data.archiveUrl) ? (
                    <a
                      href={data.archiveUrl}
                      download={data.archiveName || true}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline"
                    >
                      {data.archiveName || "Scarica archivio ZIP"}
                      {formatArchiveSize(data.archiveSize)
                        ? ` (${formatArchiveSize(data.archiveSize)})`
                        : ""}
                    </a>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
              <Field
                label="Tempo limite fase Codebase"
                value={data.timeLimit ? `${data.timeLimit} minuti` : "—"}
              />
            </>
          )}
        </dl>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-semibold text-heading text-base">Esercizi</h2>
        {question.exercises.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            La domanda non è in nessun esercizio
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {question.exercises.map((exercise) => (
              <li key={exercise.id}>
                <Link
                  href={routes.exerciseEdit(exercise.id)}
                  className={buttonVariants({
                    variant: "outline",
                    size: "sm",
                  })}
                >
                  Modifica nell&apos;esercizio {exercise.title}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function AdminQuestionPage(props: QuestionPageProps) {
  return (
    <Suspense fallback={null}>
      <QuestionContent {...props} />
    </Suspense>
  );
}
