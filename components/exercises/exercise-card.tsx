"use client";
import { routes } from "@/lib/routes";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EntityActionsMenu } from "@/components/ui/entity-actions-menu";
import { deleteExerciseAction } from "@/lib/actions/exercises";
import { Exercise } from "@/lib/data/exercises";
import { formatDate } from "@/lib/utils/dates";
import { Clock, Eye } from "lucide-react";
import Link from "next/link";

type Props = {
  exercise: Exercise;
};

export function ExerciseCard({
  exercise: { id, title, positions, timeLimit, questions, createdAt },
}: Props) {
  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-2">
        <div className="flex justify-between items-start">
          <CardTitle className="text-lg line-clamp-1">{title}</CardTitle>
          <EntityActionsMenu
            entityId={id}
            entityLabel={title}
            editHref={routes.exerciseEdit(id)}
            deleteAction={deleteExerciseAction.bind(null, id)}
            deleteTitle="Elimina esercizio"
            deleteDescription="Sei sicuro di voler eliminare questo esercizio? Questa azione non può essere annullata."
            deleteErrorMessage="Errore durante l'eliminazione dell'esercizio"
          />
        </div>
      </CardHeader>
      <CardContent className="pb-2">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            {positions && <Badge variant="outline">{positions?.title}</Badge>}
            {positions && (
              <Badge variant="outline">{positions.experienceLevel}</Badge>
            )}
            {timeLimit && (
              <Badge variant="secondary">
                <Clock className="mr-1 w-3 h-3" />
                {timeLimit} minuti
              </Badge>
            )}
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">
              {questions.length} domande
            </span>
            <span className="text-muted-foreground">
              {formatDate(createdAt)}
            </span>
          </div>
        </div>
      </CardContent>
      <CardFooter className="mt-auto pt-2">
        <div className="flex justify-between gap-2 w-full">
          <Link
            href={routes.exercise(id)}
            className={buttonVariants({
              size: "sm",
              variant: "outline",
            })}
          >
            <Eye className="mr-1 size-4 text-primary" />
            Visualizza
          </Link>
        </div>
      </CardFooter>
    </Card>
  );
}
