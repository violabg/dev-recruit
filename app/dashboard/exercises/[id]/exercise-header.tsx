import { routes } from "@/lib/routes";
import { cn } from "cn";
import PageHeader from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { SECTIONS } from "@/components/dashboard/sections";

import { getExerciseById } from "@/lib/data/exercises";
import { formatDate } from "@/lib/utils/dates";
import { sectionTrail } from "@/components/breadcrumbs";
import { Clock } from "lucide-react";
import Link from "next/link";
import { ExerciseDetailActionsClient } from "./exercise-detail-actions-client";

type Props = {
  params: Promise<{ id: string }>;
};

export async function ExerciseHeader({ params }: Props) {
  const { id } = await params;
  const exercise = await getExerciseById(id);

  if (!exercise) {
    return (
      <div className="flex flex-col justify-center items-center h-100">
        <p className="font-medium text-lg">Esercizio non trovato</p>
        <Link
          href={routes.exercises()}
          className={cn("mt-4", buttonVariants({ variant: "outline", size: "sm" }))}
        >
          Vai agli esercizi
        </Link>
      </div>
    );
  }

  const position = exercise.position;

  if (!position) {
    return (
      <div className="flex flex-col justify-center items-center h-100">
        <p className="font-medium text-lg">Posizione non trovata</p>
        <Link
          href={routes.exercises()}
          className={cn("mt-4", buttonVariants({ variant: "outline", size: "sm" }))}
        >
          Vai agli esercizi
        </Link>
      </div>
    );
  }

  return (
    <PageHeader
      title={exercise.title}
      titleTransitionName={routes.exercise(exercise.id)}
      breadcrumbs={sectionTrail(SECTIONS.exercises, { label: exercise.title })}
      info={
        <>
          <Badge variant="outline">{position.title}</Badge>
          <span className="text-muted-foreground text-sm">
            {position.experienceLevel}
          </span>
          {exercise.timeLimit && (
            <span className="inline-flex items-center text-muted-foreground text-sm">
              <Clock className="mr-1 w-3 h-3" />
              {exercise.timeLimit} minuti
            </span>
          )}
          <span className="text-muted-foreground text-sm">
            Creato il {formatDate(exercise.createdAt)}
          </span>
        </>
      }
      actionBtns={
        <ExerciseDetailActionsClient exerciseId={exercise.id} />
      }
    />
  );
}
