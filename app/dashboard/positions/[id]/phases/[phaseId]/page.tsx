import { routes } from "@/lib/routes";
import { PhasePreparationForm } from "@/components/positions/phase-preparation-form";
import {
  PhaseExerciseSection,
  type PhaseExerciseSectionProps,
} from "@/components/positions/phase-exercise-section";
import { PHASE_TYPE_LABEL } from "@/lib/presentation/phase";
import PageHeader from "@/components/page-header";
import { ProgrammingLanguageSelectItems } from "@/components/exercises/programming-language-select-items";
import { SelectOptionsSkeleton } from "@/components/skeletons";
import { getPhasePreparation } from "@/lib/data/phase-preparations";
import { getAllPresets } from "@/lib/data/presets";
import { getPositionById } from "@/lib/data/positions";
import { getFavoriteQuestions } from "@/lib/data/questions";
import { getPositionFieldOptions } from "@/lib/data/reference-data";
import { getExerciseById, getExercisePickerOptions } from "@/lib/data/exercises";
import { getSelectableUsers } from "@/lib/data/users";
import type { ExerciseCopyOption } from "@/components/positions/add-existing-exercises-dialog";
import { phaseProgressLabel } from "@/lib/presentation/application-phase";
import { SESSION_STATUS_PRESENTATION } from "@/lib/presentation/session";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth-server";
import { getApplicationsByPosition } from "@/lib/data/applications";
import { getPositionPhases } from "@/lib/data/position-phases";
import { getInterviewerSessionsInPhase } from "@/lib/data/sessions";
import { boardColumnOf } from "@/lib/utils/application-stage";
import { formatLongDateTime } from "@/lib/utils/dates";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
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
  await connection();
  const presetsPromise = getAllPresets().catch(() => []);
  const favoriteQuestionsPromise = getFavoriteQuestions().catch(() => []);

  const [preparation, position, users, pickerOptions, phases, user, fieldOptions] =
    await Promise.all([
      getPhasePreparation(phaseId),
      getPositionById(id),
      getSelectableUsers(),
      getExercisePickerOptions(),
      getPositionPhases(id),
      getCurrentUser(),
      getPositionFieldOptions().catch(() => ({ allSkills: [] })),
    ]);

  if (!preparation || preparation.positionId !== id || !position) {
    notFound();
  }

  const isInterviewer = user?.actor === "interviewer";
  const [applications, mySessions] = isInterviewer
    ? [[], await getInterviewerSessionsInPhase(phaseId, user.id)]
    : [await getApplicationsByPosition(id), []];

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
    skillSuggestions: fieldOptions.allSkills.map((skill) => skill.label),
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
    routes.positionPhase(position.id, targetId);
  const nextUnprepared = phases.find(
    (phase) => phase.id !== phaseId && !phase.isPrepared,
  );
  const nextStep = nextUnprepared
    ? {
        href: phaseHref(nextUnprepared.id),
        label: `Prepara la prossima: ${nextUnprepared.name}`,
      }
    : position.status === "draft" && !isInterviewer
      ? {
          href: routes.position(position.id, "percorso"),
          label: "Vai alla posizione per pubblicare",
        }
      : {
          href: routes.position(
            position.id,
            isInterviewer ? "percorso" : "candidati",
          ),
          label: "Vai alla posizione",
        };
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
          { label: "Posizioni", href: routes.positions() },
          { label: position.title, href: routes.position(position.id) },
          {
            label: "Percorso",
            href: routes.position(position.id, "percorso"),
          },
          { label: preparation.phaseName },
        ]}
        actionBtns={
          <>
            {previous && (
              <Link
                href={phaseHref(previous.id)}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <ChevronLeft className="size-4" />
                {previous.name}
              </Link>
            )}
            {next && (
              <Link
                href={phaseHref(next.id)}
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
            nextStep={nextStep}
          />

          <PhaseExerciseSection {...exerciseSectionProps} />
        </div>

        <aside
          aria-label={
            isInterviewer ? "Le tue sessioni" : "Candidati in questa fase"
          }
          className="flex flex-[1_1_16rem] flex-col gap-4"
        >
          {isInterviewer ? (
            <Card>
              <CardHeader>
                <CardTitle>Le tue sessioni</CardTitle>
              </CardHeader>
              <CardContent>
                {mySessions.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    Nessuna tua sessione in questa fase.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-2 text-sm">
                    {mySessions.map((session) => (
                      <li key={session.id} className="flex flex-col">
                        <Link
                          href={routes.session(session.id)}
                          className="font-medium text-primary-ink hover:underline"
                        >
                          {session.candidateName}
                        </Link>
                        <span className="text-muted-foreground text-xs">
                          {SESSION_STATUS_PRESENTATION[session.status].label} ·{" "}
                          {formatLongDateTime(session.scheduledAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : (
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
                          href={routes.application(card.applicationId)}
                          className="font-medium text-primary-ink hover:underline"
                        >
                          {card.candidateName}
                        </Link>
                        {card.currentPhase && (
                          <span className="text-muted-foreground text-xs">
                            {phaseProgressLabel(
                              card.currentPhase.status,
                              card.turn?.action === "riscontro",
                            )}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          )}
          <p className="pl-3 border-primary border-l-2 text-muted-foreground text-sm">
            La preparazione è la stessa per tutti i candidati della fase: le
            domande su un solo candidato vanno nella sua sessione.
          </p>
        </aside>
      </div>
    </div>
  );
}
