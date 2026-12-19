"use client";

import { routes } from "@/lib/routes";
import { Badge } from "@/components/ui/badge";
import { EntityActionsMenu } from "@/components/ui/entity-actions-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableRowLink } from "@/components/ui/table-row-link";
import { deleteExerciseAction } from "@/lib/actions/exercises";
import { Exercise } from "@/lib/data/exercises";
import { formatDate } from "@/lib/utils/dates";
import { ArrowUpDown, Clock } from "lucide-react";
import Link from "next/link";

interface ExerciseTableProps {
  exercises: Exercise[];
}

export function ExerciseTable({ exercises }: ExerciseTableProps) {
  return (
    <div className="border rounded-md">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[250px]">
              <div className="flex items-center">
                Titolo
                <ArrowUpDown className="ml-2 size-4" />
              </div>
            </TableHead>
            <TableHead>Posizione</TableHead>
            <TableHead>Domande</TableHead>
            <TableHead>Tempo</TableHead>
            <TableHead>Data</TableHead>
            <TableHead className="text-right">Azioni</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {exercises.map((exercise) => (
            <TableRow key={exercise.id} className="group">
              <TableCell className="relative font-medium">
                <TableRowLink href={routes.exercise(exercise.id)} opensTitle>
                  {exercise.title}
                </TableRowLink>
              </TableCell>
              <TableCell>
                {exercise.positions ? (
                  <div className="flex flex-col gap-1">
                    <span>{exercise.positions.title}</span>
                    {exercise.positions.experienceLevel && (
                      <Badge variant="outline" className="w-fit text-xs">
                        {exercise.positions.experienceLevel}
                      </Badge>
                    )}
                  </div>
                ) : (
                  <span className="text-muted-foreground">
                    Nessuna posizione
                  </span>
                )}
              </TableCell>
              <TableCell>
                <span className="text-muted-foreground">
                  {exercise.questions.length} domande
                </span>
              </TableCell>
              <TableCell>
                {exercise.timeLimit ? (
                  <Badge variant="secondary">
                    <Clock className="mr-1 w-3 h-3" />
                    {exercise.timeLimit} min
                  </Badge>
                ) : (
                  <span className="text-muted-foreground">-</span>
                )}
              </TableCell>
              <TableCell>{formatDate(exercise.createdAt)}</TableCell>
              <TableCell className="z-10 relative text-right">
                <EntityActionsMenu
                  entityId={exercise.id}
                  entityLabel={exercise.title}
                  editHref={routes.exerciseEdit(exercise.id)}
                  deleteAction={deleteExerciseAction.bind(null, exercise.id)}
                  deleteTitle="Elimina esercizio"
                  deleteDescription="Sei sicuro di voler eliminare questo esercizio? Questa azione non può essere annullata."
                  deleteErrorMessage="Errore durante l'eliminazione dell'esercizio"
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
