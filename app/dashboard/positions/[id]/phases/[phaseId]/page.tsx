import { PhasePreparationForm } from "@/components/positions/phase-preparation-form";
import {
  PhaseExerciseSection,
  type PhaseExerciseSectionProps,
} from "@/components/positions/phase-exercise-section";
import { PHASE_TYPE_LABEL } from "@/components/positions/phase-presentation";
import PageHeader from "@/components/page-header";
import { ProgrammingLanguageSelectItems } from "@/components/exercises/programming-language-select-items";
import { SelectOptionsSkeleton } from "@/components/skeletons";
import { getPhasePreparation } from "@/lib/data/phase-preparations";
import { getAllPresets } from "@/lib/data/presets";
import { getPositionById } from "@/lib/data/positions";
import { getFavoriteQuestions } from "@/lib/data/questions";
import { getExerciseById, getExercisePickerOptions } from "@/lib/data/exercises";
import { getSelectableUsers } from "@/lib/data/users";
import type { ExerciseCopyOption } from "@/components/positions/add-existing-exercises-dialog";
import { APPLICATION_PHASE_STATUS_PRESENTATION } from "@/components/applications/application-phase-presentation";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getApplicationsByPosition } from "@/lib/data/applications";
import { getPositionPhases } from "@/lib/data/position-phases";
import { boardColumnOf } from "@/lib/utils/application-stage";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PhasePreparationSkeleton } from "./fallbacks";

type PhasePageParams = Promise<{ id: string; phaseId: string }>;

export default function PhasePreparationPage({
  params,
}: {
  params: PhasePageParams;
}) {
  return (
    <Suspense fallback={<PhasePreparationSkeleton />}>
      <PhasePreparationContent params={params} />
    </Suspense>
  );
}

async function PhasePreparationContent({ params }: { params: PhasePageParams }) {
  const { id, phaseId } = await params;
  const presetsPromise = getAllPresets().catch(() => []);
  const favoriteQuestionsPromise = getFavoriteQuestions().catch(() => []);

  const [preparation, position, users, pickerOptions, phases, applications] =
    await Promise.all([
      getPhasePreparation(phaseId),
      getPositionById(id),
      getSelectableUsers(),
      getExercisePickerOptions(),
      getPositionPhases(id),
      getApplicationsByPosition(id),
    ]);

  if (!preparation || preparation.positionId !== id || !position) {
    notFound();
  }

  // Anyone active can interview, the responsible included
  const interviewers = users.map((user) => ({ id: user.id, name: user.name }));

  const exerciseCopies = (
    await Promise.all(
      pickerOptions.map(async (option) => {
        const exercise = await getExerciseById(option.id);
        if (!exercise) return null;
        return { ...option, questions: exercise.questions };
      }),
    )
  ).filter((option): option is ExerciseCopyOption => option !== null);

  const exerciseSectionProps: PhaseExerciseSectionProps = {
    positionId: position.id,
    positionPhaseId: preparation.positionPhaseId,
    exercise: preparation.exercise,
    position: {
      id: position.id,
      title: position.title,
      experienceLevel: position.experienceLevel,
      skills: position.skills,
    },
    presetsPromise,
    favoriteQuestionsPromise,
    exercisesPromise: Promise.resolve(exerciseCopies),
    languageOptions: (
      <Suspense fallback={<SelectOptionsSkeleton />}>
        <ProgrammingLanguageSelectItems />
      </Suspense>
    ),
  };

  const index = phases.findIndex((phase) => phase.id === phaseId);
  const previous = index > 0 ? phases[index - 1] : undefined;
  const next = index >= 0 ? phases[index + 1] : undefined;
  const phaseHref = (targetId: string) =>
    `/dashboard/positions/${position.id}/phases/${targetId}`;
  const inPhase = applications.filter(
    (card) =>
      boardColumnOf({ stage: card.stage, currentPhase: card.currentPhase }) ===
      `phase:${phaseId}`,
  );

  return (
    <div className="flex flex-col">
      <PageHeader
        title={preparation.phaseName}
        description={`${PHASE_TYPE_LABEL[preparation.phaseType]} · fase ${index + 1} di ${phases.length} di ${position.title}`}
        breadcrumbs={[
          { label: "Posizioni", href: "/dashboard/positions" },
          { label: position.title, href: `/dashboard/positions/${position.id}` },
          {
            label: "Percorso",
            href: `/dashboard/positions/${position.id}?tab=percorso`,
          },
          { label: preparation.phaseName },
        ]}
        actionBtns={
          <>
            {previous && (
              <Link
                href={phaseHref(previous.id) as never}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <ChevronLeft className="size-4" />
                {previous.name}
              </Link>
            )}
            {next && (
              <Link
                href={phaseHref(next.id) as never}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                {next.name}
                <ChevronRight className="size-4" />
              </Link>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-start gap-8">
        <div className="flex flex-col flex-[999_1_36rem] gap-4 min-w-0">
          <PhasePreparationForm
            positionPhaseId={preparation.positionPhaseId}
            version={preparation.version}
            items={preparation.items}
            interviewerIds={preparation.interviewers.map(
              (entry) => entry.userId,
            )}
            users={interviewers}
          />

          <PhaseExerciseSection {...exerciseSectionProps} />
        </div>

        <aside
          aria-label="Candidati in questa fase"
          className="flex flex-[1_1_16rem] flex-col gap-4"
        >
          <Card>
            <CardHeader>
              <CardTitle>In questa fase</CardTitle>
            </CardHeader>
            <CardContent>
              {inPhase.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Nessun candidato per ora.
                </p>
              ) : (
                <ul className="flex flex-col gap-2 text-sm">
                  {inPhase.map((card) => (
                    <li key={card.applicationId} className="flex flex-col">
                      <Link
                        href={
                          `/dashboard/applications/${card.applicationId}` as never
                        }
                        className="font-medium text-primary-ink hover:underline"
                      >
                        {card.candidateName}
                      </Link>
                      {card.currentPhase && (
                        <span className="text-muted-foreground text-xs">
                          {
                            APPLICATION_PHASE_STATUS_PRESENTATION[
                              card.currentPhase.status
                            ].label
                          }
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <p className="pl-3 border-primary border-l-2 text-muted-foreground text-sm">
            La preparazione è la stessa per tutti i candidati della fase: le
            domande su un solo candidato vanno nella sua sessione.
          </p>
        </aside>
      </div>
    </div>
  );
}
